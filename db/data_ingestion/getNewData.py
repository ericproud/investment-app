from datetime import date

import pandas as pd
import yfinance as yf

# References https://stackoverflow.com/questions/79291334/drop-the-ticker-row-of-yfinance-dataframe, https://stackoverflow.com/questions/63107594/how-to-deal-with-multi-level-column-names-downloaded-with-yfinance

codes = pd.read_csv("../static_data/SP500History.csv")["Code"].unique()
tables = []

for code in codes:
    data = yf.download(code.replace(".", "-"), start="2018-02-08", end=date.today(), multi_level_index=False)
    data["Code"] = code
    tables.append(data)

df = pd.concat(tables)          
df.index.name = "Timestamp"
df["Volume"] = df["Volume"].astype("int64")
df[["Open", "High", "Low", "Close"]] = df[["Open", "High", "Low", "Close"]].round(2)
df[["Open", "High", "Low", "Close", "Volume", "Code"]].to_csv("../static_data/SP500New.csv")
