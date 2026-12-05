import { db, sql } from "../client.js";
import { getViewableStockLists } from "./stock_lists.js";

/*
CREATE TABLE IF NOT EXISTS StockListReviews (
  stock_list_id INTEGER NOT NULL REFERENCES StockLists(id) ON DELETE CASCADE,
  reviewer_user_id INTEGER NOT NULL REFERENCES Users(id),
  review_body VARCHAR(4000) NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (stock_list_id, reviewer_user_id)
);
*/

export async function getStockListReviews(user_id, stock_list_id) {
  return await db.tx(async (tx) => {
    const lists = await tx.query(sql`
      SELECT user_id, is_public
      FROM StockLists
      WHERE id = ${stock_list_id};
    `);

    if (lists.length !== 1) {
      throw new Error("Invalid stock list");
    }

    if (lists[0].is_public || Number(lists[0].user_id) === Number(user_id)) {
      return await tx.query(sql`
        SELECT reviewer_user_id, review_body, updated_at
        FROM StockListReviews
        WHERE stock_list_id = ${stock_list_id};
      `);
    }

    return await tx.query(sql`
      SELECT reviewer_user_id, review_body, updated_at
      FROM StockListReviews
      WHERE stock_list_id = ${stock_list_id}
        AND reviewer_user_id = ${user_id};
    `);
  });
}

export async function createStockListReview(user_id, stock_list_id, review_body) {
  if (typeof review_body !== "string" || !review_body.trim()) {
    throw new Error("Review body can't be empty");
  }
  if (review_body.length > 4000) {
    throw new Error("Review body exceeds 4000 characters");
  }
  return await db.tx(async (tx) => {
    const viewableStockLists = await getViewableStockLists(user_id);

    if (!viewableStockLists.some((list) => Number(list.id) === Number(stock_list_id))) {
      throw new Error("Invalid stock list");
    }

    return await tx.query(sql`
      INSERT INTO StockListReviews (stock_list_id, reviewer_user_id, review_body)
      VALUES (${stock_list_id}, ${user_id}, ${review_body})
      ON CONFLICT (stock_list_id, reviewer_user_id)
      DO UPDATE SET 
        review_body = ${review_body},
        updated_at = CURRENT_TIMESTAMP;
      `);
  });
}

export async function getMyStockListReviews(user_id) {
  return await db.query(sql`
    SELECT s.label as stock_list_name, owner.display_name AS owner_name, reviewer.display_name AS reviewer_name, r.review_body, r.updated_at, s.id as stock_list_id
    FROM StockListReviews r
    JOIN Users reviewer ON reviewer.id = r.reviewer_user_id
    JOIN StockLists s ON s.id = r.stock_list_id
    JOIN Users owner ON owner.id = s.user_id
    WHERE r.reviewer_user_id = ${user_id}
    ORDER BY s.id;
  `);
}

export async function deleteStockListReview(user_id, stock_list_id, reviewer_user_id = user_id) {
  const deleted = await db.query(sql`
    DELETE FROM StockListReviews AS r
    USING StockLists AS l
    WHERE r.stock_list_id = l.id
      AND r.stock_list_id = ${stock_list_id}
      AND r.reviewer_user_id = ${reviewer_user_id}
      AND (r.reviewer_user_id = ${user_id} OR l.user_id = ${user_id})
    RETURNING r.stock_list_id;
  `);
  if (deleted.length !== 1) {
    throw new Error("No review to delete");
  }
  return deleted;
}
