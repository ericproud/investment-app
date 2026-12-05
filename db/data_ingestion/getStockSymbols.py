from pathlib import Path

import pandas as pd

DATA_DIR = Path(__file__).resolve().parent.parent / "static_data"


def main():
    symbols = pd.read_csv(DATA_DIR / "SP500History.csv", usecols=["Code"])["Code"]
    symbols.drop_duplicates().to_csv(DATA_DIR / "StockSymbols.csv", index=False)


if __name__ == "__main__":
    main()
