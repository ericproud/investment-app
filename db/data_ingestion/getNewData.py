"""Download optional recent observations without modifying the database."""
import argparse
from datetime import date
from pathlib import Path
import sys
import time

import numpy as np
import pandas as pd

DATA_DIR = Path(__file__).resolve().parent.parent / "static_data"
START = "2018-02-08"
COLUMNS = ["Open", "High", "Low", "Close", "Volume"]


def normalize(data, code, end):
    if data.empty or not set(COLUMNS).issubset(data.columns):
        raise ValueError("No usable price history")
    result = data[COLUMNS].copy()
    result.index = pd.to_datetime(result.index).tz_localize(None).normalize()
    result = result.sort_index()
    if result.index.hasnans or result.index.has_duplicates or result.index.min() < pd.Timestamp(START) or result.index.max() >= pd.Timestamp(end):
        raise ValueError("Duplicate or out-of-range observation dates")
    for col in COLUMNS:
        result[col] = pd.to_numeric(result[col], errors="raise")
    for col in COLUMNS:
        values = result[col].dropna()
        if not np.isfinite(values).all() or (values < 0).any():
            raise ValueError(f"Invalid {col}")
    volume = result["Volume"]
    if result[["Close", "Volume"]].isna().any().any() or (volume % 1 != 0).any() or (volume >= 2**63).any():
        raise ValueError("Missing close or invalid integer volume")
    result["Volume"] = volume.astype("int64")
    result.index.name = "Timestamp"
    result["Code"] = code
    return result


def download_one(download, code, end, attempts=3):
    for attempt in range(attempts):
        try:
            data = download(code.replace(".", "-"), start=START, end=end,
                            auto_adjust=False, multi_level_index=False,
                            progress=False, threads=False, timeout=20)
            return normalize(data, code, end)
        except Exception:
            if attempt == attempts - 1:
                raise
            time.sleep(2 ** attempt)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--end", default=date.today().isoformat(), help="Exclusive end date (YYYY-MM-DD)")
    parser.add_argument("--allow-partial", action="store_true", help="Explicitly allow output when some symbols fail")
    parser.add_argument("--output", type=Path, default=DATA_DIR / "SP500New.csv")
    args = parser.parse_args()
    end = date.fromisoformat(args.end).isoformat()
    if end <= START:
        parser.error("--end must follow " + START)
    import yfinance as yf
    codes = pd.read_csv(DATA_DIR / "SP500History.csv", usecols=["Code"])["Code"].drop_duplicates()
    frames, failures = [], []
    for code in codes:
        try:
            frames.append(download_one(yf.download, code, end))
        except Exception as exc:
            failures.append((code, str(exc)))
            print(f"{code}: {exc}", file=sys.stderr)
    print(f"Downloaded {len(frames)}/{len(codes)} symbols; {len(failures)} failures.")
    if not frames or (failures and not args.allow_partial):
        raise SystemExit("Download incomplete; existing CSV unchanged. Review failures before using --allow-partial.")
    output = args.output.resolve()
    temporary = output.with_suffix(output.suffix + ".tmp")
    try:
        pd.concat(frames).to_csv(temporary, columns=COLUMNS + ["Code"], date_format="%Y-%m-%d")
        temporary.replace(output)
    finally:
        temporary.unlink(missing_ok=True)
    print(f"Wrote {output}. Review coverage and historical price adjustment compatibility before importing.")


if __name__ == "__main__":
    main()
