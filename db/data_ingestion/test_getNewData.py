import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

import numpy as np
import pandas as pd

import getNewData as ingestion


def sample():
    return pd.DataFrame(
        {"Open": [np.nan, 11], "High": [12, 13], "Low": [9, 10],
         "Close": [10, 12], "Volume": [100, 200]},
        index=pd.to_datetime(["2018-02-08", "2018-02-09"]),
    )


class IngestionTest(unittest.TestCase):
    def test_normalize_preserves_prices_and_nulls(self):
        rows = ingestion.normalize(sample(), "BRK.B", "2018-02-10")
        self.assertEqual(rows["Code"].tolist(), ["BRK.B", "BRK.B"])
        self.assertEqual(rows["Close"].tolist(), [10, 12])
        self.assertTrue(pd.isna(rows.iloc[0]["Open"]))
        self.assertEqual(str(rows["Volume"].dtype), "int64")

    def test_reject_bad_observations(self):
        for column, value in [("Close", np.nan), ("Close", np.inf),
                              ("High", -1), ("Volume", 1.5)]:
            with self.subTest(column=column, value=value):
                rows = sample().astype(float)
                rows.loc[rows.index[0], column] = value
                with self.assertRaises(ValueError):
                    ingestion.normalize(rows, "TEST", "2018-02-10")
        with self.assertRaises(ValueError):
            ingestion.normalize(sample(), "TEST", "2018-02-09")
        with self.assertRaises(ValueError):
            ingestion.normalize(pd.concat([sample(), sample()]), "TEST", "2018-02-10")

    def test_retry_and_price_convention(self):
        download = Mock(side_effect=[OSError("temporary failure"), sample()])
        with patch.object(ingestion.time, "sleep"):
            rows = ingestion.download_one(download, "BRK.B", "2018-02-10")
        self.assertEqual(download.call_count, 2)
        self.assertEqual(download.call_args.args, ("BRK-B",))
        self.assertIs(download.call_args.kwargs["auto_adjust"], False)
        self.assertEqual(rows.iloc[0]["Code"], "BRK.B")

    def test_incomplete_download_keeps_existing_file(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "prices.csv"
            output.write_text("existing file", encoding="utf8")
            normalized = ingestion.normalize(sample(), "GOOD", "2018-02-10")
            args = ["getNewData.py", "--end", "2018-02-10", "--output", str(output)]
            with patch.dict(sys.modules, {"yfinance": SimpleNamespace(download=Mock())}), \
                 patch.object(ingestion.pd, "read_csv", return_value=pd.DataFrame({"Code": ["GOOD", "MISSING"]})), \
                 patch.object(ingestion, "download_one", side_effect=[normalized, ValueError("no prices")]), \
                 patch.object(sys, "argv", args):
                with self.assertRaises(SystemExit):
                    ingestion.main()
            self.assertEqual(output.read_text(encoding="utf8"), "existing file")
            with patch.dict(sys.modules, {"yfinance": SimpleNamespace(download=Mock())}), \
                 patch.object(ingestion.pd, "read_csv", return_value=pd.DataFrame({"Code": ["GOOD", "MISSING"]})), \
                 patch.object(ingestion, "download_one", side_effect=[normalized, ValueError("no prices")]), \
                 patch.object(sys, "argv", args + ["--allow-partial"]):
                ingestion.main()
            self.assertIn("Timestamp,Open,High,Low,Close,Volume,Code", output.read_text(encoding="utf8"))
            self.assertFalse(output.with_suffix(".csv.tmp").exists())


if __name__ == "__main__":
    unittest.main()
