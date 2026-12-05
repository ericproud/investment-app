-- Run against an initialized database with the application stopped.
-- Only constraints and derived caches change; no user or transaction rows are removed.
LOCK TABLE Users, Stocks, Portfolios, PortfolioHoldings, CashTransactions,
  StockTransactions, HistData, NewData, StockStats, StockPairStats,
  FriendStates, StockLists, StockListHoldings, StockListShares, StockListReviews
  IN ACCESS EXCLUSIVE MODE;

DO $migration$
DECLARE
  item RECORD;
  existing RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM Users GROUP BY display_name HAVING COUNT(*) > 1) THEN
    RAISE EXCEPTION 'Duplicate display names exist; resolve them before migrating.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid = 'users'::regclass AND c.contype = 'u'
      AND c.conkey = ARRAY[(SELECT attnum FROM pg_attribute
        WHERE attrelid = 'users'::regclass AND attname = 'display_name')]
  ) THEN
    ALTER TABLE Users ADD CONSTRAINT users_display_name_key UNIQUE (display_name);
  END IF;

  -- Restore the previous restrictive relationships, preserving the
  -- original cascades for holdings, shares and reviews owned by a collection.
  FOR item IN SELECT * FROM (VALUES
    ('portfolios','user_id','users','id'),
    ('portfolioholdings','stock_symbol','stocks','symbol'),
    ('cashtransactions','portfolio_id','portfolios','id'),
    ('stocktransactions','portfolio_id','portfolios','id'),
    ('stocktransactions','stock_symbol','stocks','symbol'),
    ('histdata','stock_symbol','stocks','symbol'),
    ('newdata','stock_symbol','stocks','symbol'),
    ('stockstats','stock_symbol','stocks','symbol'),
    ('stockpairstats','low_stock_symbol','stocks','symbol'),
    ('stockpairstats','high_stock_symbol','stocks','symbol'),
    ('friendstates','low_user_id','users','id'),
    ('friendstates','high_user_id','users','id'),
    ('friendstates','requester_user_id','users','id'),
    ('stocklists','user_id','users','id'),
    ('stocklistholdings','stock_symbol','stocks','symbol'),
    ('stocklistshares','recipient_user_id','users','id'),
    ('stocklistreviews','reviewer_user_id','users','id')
  ) AS f(tbl,col,ref_tbl,ref_col)
  LOOP
    SELECT c.conname, c.confdeltype INTO STRICT existing
    FROM pg_constraint c
    WHERE c.contype = 'f' AND c.conrelid = to_regclass(item.tbl)
      AND c.confrelid = to_regclass(item.ref_tbl)
      AND c.conkey = ARRAY[(SELECT attnum FROM pg_attribute
          WHERE attrelid = to_regclass(item.tbl) AND attname = item.col)]
      AND c.confkey = ARRAY[(SELECT attnum FROM pg_attribute
          WHERE attrelid = to_regclass(item.ref_tbl) AND attname = item.ref_col)];
    IF existing.confdeltype NOT IN ('a','c') THEN
      RAISE EXCEPTION 'Unexpected delete policy for %.%', item.tbl, item.col;
    END IF;
    IF existing.confdeltype = 'c' THEN
      EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', item.tbl, existing.conname);
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %I(%I)',
        item.tbl, existing.conname, item.col, item.ref_tbl, item.ref_col);
    END IF;
  END LOOP;

  SELECT conname, pg_get_constraintdef(oid) AS definition INTO STRICT existing
  FROM pg_constraint
  WHERE conrelid = 'stocktransactions'::regclass
    AND conname = 'stocktransactions_share_price_check' AND contype = 'c';
  IF existing.definition = 'CHECK ((share_price > (0)::numeric))' THEN
    ALTER TABLE StockTransactions DROP CONSTRAINT stocktransactions_share_price_check;
    ALTER TABLE StockTransactions ADD CONSTRAINT stocktransactions_share_price_check CHECK (share_price >= 0);
  ELSIF existing.definition <> 'CHECK ((share_price >= (0)::numeric))' THEN
    RAISE EXCEPTION 'Unexpected share price constraint: %', existing.definition;
  END IF;
END
$migration$;

-- Bulk loads made before the repaired importer may have left stale statistics.
DELETE FROM StockStats;
DELETE FROM StockPairStats;
