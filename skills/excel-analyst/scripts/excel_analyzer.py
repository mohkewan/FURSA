#!/usr/bin/env python3
"""
Excel Analyzer Script
Analyzes an Excel file and produces a structured summary of its contents,
including sheet names, data types, statistics, missing values, and potential issues.

Usage:
    python excel_analyzer.py <input_file.xlsx> [--output <output_summary.json>]
"""

import sys
import json
import argparse
from pathlib import Path

try:
    import openpyxl
    from openpyxl.utils import get_column_letter
except ImportError:
    print("ERROR: openpyxl is required. Install with: pip install openpyxl")
    sys.exit(1)

try:
    import pandas as pd
    import numpy as np
    HAS_PANDAS = True
except ImportError:
    HAS_PANDAS = False


def analyze_excel(file_path: str) -> dict:
    """Analyze an Excel file and return a comprehensive summary."""
    result = {
        "file_name": Path(file_path).name,
        "file_size_kb": round(Path(file_path).stat().st_size / 1024, 2),
        "sheets": [],
        "total_sheets": 0,
        "issues": [],
        "recommendations": []
    }

    wb = openpyxl.load_workbook(file_path, data_only=True)
    result["total_sheets"] = len(wb.sheetnames)

    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        sheet_info = analyze_sheet(ws, sheet_name, file_path)
        result["sheets"].append(sheet_info)

    wb.close()

    # Generate recommendations
    result["recommendations"] = generate_recommendations(result)

    return result


def analyze_sheet(ws, sheet_name: str, file_path: str) -> dict:
    """Analyze a single worksheet."""
    sheet_info = {
        "name": sheet_name,
        "rows": ws.max_row or 0,
        "columns": ws.max_column or 0,
        "is_empty": (ws.max_row is None or ws.max_row == 0),
        "headers": [],
        "column_types": {},
        "missing_values": {},
        "has_formulas": False,
        "formula_count": 0,
        "has_merged_cells": len(ws.merged_cells.ranges) > 0,
        "merged_cell_count": len(ws.merged_cells.ranges),
        "statistics": {}
    }

    if sheet_info["is_empty"]:
        return sheet_info

    # Extract headers (first row)
    for col in range(1, (ws.max_column or 0) + 1):
        cell = ws.cell(row=1, column=col)
        header = str(cell.value) if cell.value is not None else f"Column_{col}"
        sheet_info["headers"].append(header)

    # Analyze columns
    for col in range(1, (ws.max_column or 0) + 1):
        col_letter = get_column_letter(col)
        header = sheet_info["headers"][col - 1] if col - 1 < len(sheet_info["headers"]) else f"Col_{col}"
        types_found = set()
        missing_count = 0
        numeric_values = []
        formula_count = 0

        for row in range(2, (ws.max_row or 0) + 1):
            cell = ws.cell(row=row, column=col)

            if cell.value is None or str(cell.value).strip() == "":
                missing_count += 1
                continue

            # Check for formulas (load workbook without data_only to detect)
            if isinstance(cell.value, str) and cell.value.startswith("="):
                formula_count += 1
                sheet_info["has_formulas"] = True

            # Detect type
            if isinstance(cell.value, (int, float)):
                types_found.add("numeric")
                numeric_values.append(float(cell.value))
            elif isinstance(cell.value, str):
                types_found.add("text")
            elif hasattr(cell.value, 'strftime'):
                types_found.add("date")
            else:
                types_found.add(type(cell.value).__name__)

        total_data_rows = (ws.max_row or 1) - 1
        sheet_info["column_types"][header] = list(types_found) if types_found else ["empty"]
        sheet_info["missing_values"][header] = {
            "count": missing_count,
            "percentage": round((missing_count / total_data_rows * 100), 1) if total_data_rows > 0 else 0
        }
        sheet_info["formula_count"] += formula_count

        # Calculate statistics for numeric columns
        if numeric_values:
            sheet_info["statistics"][header] = {
                "count": len(numeric_values),
                "sum": round(sum(numeric_values), 2),
                "mean": round(sum(numeric_values) / len(numeric_values), 2),
                "min": round(min(numeric_values), 2),
                "max": round(max(numeric_values), 2)
            }

    # Also check formulas in the non-data_only workbook
    try:
        wb_formulas = openpyxl.load_workbook(
            str(Path(ws.parent.path if hasattr(ws.parent, 'path') else "")),
            data_only=False
        )
    except Exception:
        pass

    return sheet_info


def generate_recommendations(result: dict) -> list:
    """Generate recommendations based on analysis."""
    recs = []

    for sheet in result["sheets"]:
        if sheet["is_empty"]:
            recs.append(f"الورقة '{sheet['name']}' فارغة - يُنصح بحذفها أو إضافة بيانات.")
            continue

        # Check for missing values
        for header, mv in sheet["missing_values"].items():
            if mv["percentage"] > 20:
                recs.append(
                    f"الورقة '{sheet['name']}' - العمود '{header}': نسبة القيم المفقودة عالية ({mv['percentage']}%). "
                    f"يُنصح بمعالجتها."
                )

        # Check for mixed types
        for header, types in sheet["column_types"].items():
            if len(types) > 1 and "empty" not in types:
                recs.append(
                    f"الورقة '{sheet['name']}' - العمود '{header}': يحتوي على أنواع بيانات مختلطة ({', '.join(types)}). "
                    f"يُنصح بتوحيد نوع البيانات."
                )

        # Check for formulas
        if not sheet["has_formulas"] and sheet["rows"] > 2:
            recs.append(
                f"الورقة '{sheet['name']}': لا تحتوي على معادلات. "
                f"يُنصح بإضافة معادلات ديناميكية بدلاً من القيم الثابتة."
            )

        # Check for merged cells
        if sheet["merged_cell_count"] > 10:
            recs.append(
                f"الورقة '{sheet['name']}': تحتوي على {sheet['merged_cell_count']} خلية مدمجة. "
                f"الدمج المفرط قد يعيق التحليل والمعادلات."
            )

    return recs


def print_summary(result: dict):
    """Print a formatted summary to console."""
    print("=" * 70)
    print(f"  تحليل ملف: {result['file_name']}")
    print(f"  حجم الملف: {result['file_size_kb']} KB")
    print(f"  عدد الأوراق: {result['total_sheets']}")
    print("=" * 70)

    for sheet in result["sheets"]:
        print(f"\n--- الورقة: {sheet['name']} ---")
        if sheet["is_empty"]:
            print("  (فارغة)")
            continue

        print(f"  الصفوف: {sheet['rows']} | الأعمدة: {sheet['columns']}")
        print(f"  المعادلات: {'نعم' if sheet['has_formulas'] else 'لا'} ({sheet['formula_count']} معادلة)")
        print(f"  خلايا مدمجة: {sheet['merged_cell_count']}")

        if sheet["headers"]:
            print(f"  العناوين: {', '.join(sheet['headers'][:10])}" +
                  ("..." if len(sheet["headers"]) > 10 else ""))

        if sheet["statistics"]:
            print("\n  الإحصائيات:")
            for col, stats in list(sheet["statistics"].items())[:5]:
                print(f"    {col}: المجموع={stats['sum']:,.2f} | المتوسط={stats['mean']:,.2f} | "
                      f"الحد الأدنى={stats['min']:,.2f} | الحد الأقصى={stats['max']:,.2f}")

    if result["recommendations"]:
        print(f"\n{'=' * 70}")
        print("  التوصيات:")
        print("=" * 70)
        for i, rec in enumerate(result["recommendations"], 1):
            print(f"  {i}. {rec}")

    print()


def main():
    parser = argparse.ArgumentParser(description="تحليل ملف Excel وإنتاج ملخص شامل")
    parser.add_argument("input_file", help="مسار ملف Excel المُدخل")
    parser.add_argument("--output", "-o", help="مسار ملف JSON للمخرجات (اختياري)")
    args = parser.parse_args()

    if not Path(args.input_file).exists():
        print(f"ERROR: الملف غير موجود: {args.input_file}")
        sys.exit(1)

    result = analyze_excel(args.input_file)
    print_summary(result)

    if args.output:
        with open(args.output, "w", encoding="utf-8") as f:
            json.dump(result, f, ensure_ascii=False, indent=2)
        print(f"تم حفظ التحليل في: {args.output}")

    return result


if __name__ == "__main__":
    main()
