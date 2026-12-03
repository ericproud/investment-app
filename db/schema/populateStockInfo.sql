\COPY Stocks(symbol) FROM '../static_data/StockSymbols.csv' DELIMITER ',' CSV HEADER;

\COPY HistData(at_date, open_price, high_price, low_price, close_price, trade_volume, stock_symbol) FROM '../static_data/SP500History.csv' DELIMITER ',' CSV HEADER;

\COPY NewData(at_date, open_price, high_price, low_price, close_price, trade_volume, stock_symbol) FROM '../static_data/SP500New.csv' DELIMITER ',' CSV HEADER;