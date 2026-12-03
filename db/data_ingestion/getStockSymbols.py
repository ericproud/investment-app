import pandas as pd

df = pd.read_csv("../static_data/SP500History.csv")
symbols = df["Code"].drop_duplicates()

symbols.to_csv("../static_data/StockSymbols.csv", index=False)
