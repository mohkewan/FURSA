#!/usr/bin/env python3
"""
Excel Builder Script
Applies professional formatting (Delmon Investment branding) to Excel files.
Creates dashboards, charts, and applies consistent styling.

Usage:
    python excel_builder.py <input_file.xlsx> <output_file.xlsx> [--dashboard] [--charts]
"""

import sys
import argparse
from pathlib import Path
from copy import copy

try:
    import openpyxl
    from openpyxl.styles import (
        Font, PatternFill, Alignment, Border, Side, NamedStyle, numbers
    )
    from openpyxl.chart import (
        BarChart, PieChart, LineChart, Reference
    )
    from openpyxl.chart.label import DataLabelList
    from openpyxl.utils import get_column_letter
    from openpyxl.worksheet.datavalidation import DataValidation
except ImportError:
    print("ERROR: openpyxl is required. Install with: pip install openpyxl")
    sys.exit(1)


# ============================================================
# Delmon Investment Branding Constants
# ============================================================
DELMON_COLORS = {
    "primary_dark": "1B3A4B",      # أزرق داكن - العناوين الرئيسية
    "primary": "2E6B8A",           # أزرق متوسط - العناوين الفرعية
    "primary_light": "4A9CC7",     # أزرق فاتح - التمييز
    "accent_gold": "C8A951",       # ذهبي - التمييز والأرقام المهمة
    "accent_green": "2E7D32",      # أخضر - القيم الإيجابية
    "accent_red": "C62828",        # أحمر - القيم السلبية / التنبيهات
    "bg_light": "F5F8FA",         # خلفية فاتحة للصفوف المتبادلة
    "bg_header": "1B3A4B",        # خلفية العناوين
    "text_white": "FFFFFF",       # نص أبيض
    "text_dark": "2C3E50",        # نص داكن
    "border_color": "BDC3C7",     # لون الحدود
}

DELMON_FONT_NAME = "GE SS Two"    # الخط الرسمي
FALLBACK_FONT = "Calibri"         # خط بديل

HEADER_FONT = Font(
    name=DELMON_FONT_NAME, size=11, bold=True, color=DELMON_COLORS["text_white"]
)
HEADER_FILL = PatternFill(
    start_color=DELMON_COLORS["bg_header"],
    end_color=DELMON_COLORS["bg_header"],
    fill_type="solid"
)
HEADER_ALIGNMENT = Alignment(
    horizontal="center", vertical="center", wrap_text=True
)

DATA_FONT = Font(name=DELMON_FONT_NAME, size=10, color=DELMON_COLORS["text_dark"])
DATA_FONT_BOLD = Font(
    name=DELMON_FONT_NAME, size=10, bold=True, color=DELMON_COLORS["text_dark"]
)

ALT_ROW_FILL = PatternFill(
    start_color=DELMON_COLORS["bg_light"],
    end_color=DELMON_COLORS["bg_light"],
    fill_type="solid"
)
NO_FILL = PatternFill(fill_type=None)

POSITIVE_FONT = Font(
    name=DELMON_FONT_NAME, size=10, bold=True, color=DELMON_COLORS["accent_green"]
)
NEGATIVE_FONT = Font(
    name=DELMON_FONT_NAME, size=10, bold=True, color=DELMON_COLORS["accent_red"]
)

THIN_BORDER = Border(
    left=Side(style="thin", color=DELMON_COLORS["border_color"]),
    right=Side(style="thin", color=DELMON_COLORS["border_color"]),
    top=Side(style="thin", color=DELMON_COLORS["border_color"]),
    bottom=Side(style="thin", color=DELMON_COLORS["border_color"])
)

TITLE_FONT = Font(
    name=DELMON_FONT_NAME, size=16, bold=True, color=DELMON_COLORS["primary_dark"]
)
SUBTITLE_FONT = Font(
    name=DELMON_FONT_NAME, size=12, bold=True, color=DELMON_COLORS["primary"]
)

# Number formats
NUM_FORMAT_CURRENCY = '#,##0.00 "SAR"'
NUM_FORMAT_PERCENTAGE = '0.00%'
NUM_FORMAT_NUMBER = '#,##0.00'
NUM_FORMAT_INTEGER = '#,##0'


def apply_delmon_formatting(ws, has_header=True):
    """Apply Delmon Investment branding to a worksheet."""
    if ws.max_row is None or ws.max_row == 0:
        return

    max_col = ws.max_column or 1
    max_row = ws.max_row or 1

    # Format header row
    if has_header:
        for col in range(1, max_col + 1):
            cell = ws.cell(row=1, column=col)
            cell.font = HEADER_FONT
            cell.fill = HEADER_FILL
            cell.alignment = HEADER_ALIGNMENT
            cell.border = THIN_BORDER

    # Format data rows with alternating colors
    start_row = 2 if has_header else 1
    for row in range(start_row, max_row + 1):
        for col in range(1, max_col + 1):
            cell = ws.cell(row=row, column=col)
            cell.font = DATA_FONT
            cell.border = THIN_BORDER
            cell.alignment = Alignment(
                horizontal="center", vertical="center", wrap_text=True
            )

            # Alternating row colors
            if (row - start_row) % 2 == 1:
                cell.fill = ALT_ROW_FILL
            else:
                cell.fill = NO_FILL

            # Color negative/positive numbers
            if isinstance(cell.value, (int, float)):
                if cell.value < 0:
                    cell.font = NEGATIVE_FONT
                elif cell.value > 0 and _is_financial_column(ws, col):
                    cell.font = POSITIVE_FONT

    # Auto-fit column widths (approximate)
    for col in range(1, max_col + 1):
        max_length = 0
        col_letter = get_column_letter(col)
        for row in range(1, min(max_row + 1, 100)):
            cell = ws.cell(row=row, column=col)
            if cell.value:
                max_length = max(max_length, len(str(cell.value)))
        adjusted_width = min(max(max_length + 4, 12), 40)
        ws.column_dimensions[col_letter].width = adjusted_width

    # Freeze header row
    if has_header:
        ws.freeze_panes = "A2"

    # Set RTL for Arabic content
    ws.sheet_properties.pageSetUpPr = None
    ws.sheet_view.rightToLeft = True


def _is_financial_column(ws, col):
    """Check if a column likely contains financial data based on header."""
    header = ws.cell(row=1, column=col).value
    if header is None:
        return False
    header_str = str(header).lower()
    financial_keywords = [
        "amount", "total", "revenue", "cost", "profit", "loss", "price",
        "salary", "budget", "expense", "income", "net", "gross",
        "مبلغ", "إجمالي", "إيراد", "تكلفة", "ربح", "خسارة", "سعر",
        "راتب", "ميزانية", "مصروف", "دخل", "صافي", "إيجار", "قيمة"
    ]
    return any(kw in header_str for kw in financial_keywords)


def apply_currency_format(ws, columns=None):
    """Apply SAR currency format to specified columns or auto-detect."""
    if ws.max_row is None:
        return

    if columns is None:
        columns = []
        for col in range(1, (ws.max_column or 0) + 1):
            if _is_financial_column(ws, col):
                columns.append(col)

    for col in columns:
        for row in range(2, (ws.max_row or 0) + 1):
            cell = ws.cell(row=row, column=col)
            if isinstance(cell.value, (int, float)):
                cell.number_format = NUM_FORMAT_CURRENCY


def add_title_row(ws, title: str, subtitle: str = "", start_row: int = 1):
    """Add a branded title section at the top of a worksheet."""
    ws.insert_rows(1, 3 if subtitle else 2)

    # Title
    title_cell = ws.cell(row=1, column=1, value=title)
    title_cell.font = TITLE_FONT
    title_cell.alignment = Alignment(horizontal="right", vertical="center")
    ws.merge_cells(
        start_row=1, start_column=1,
        end_row=1, end_column=min(ws.max_column or 6, 10)
    )

    # Subtitle
    if subtitle:
        sub_cell = ws.cell(row=2, column=1, value=subtitle)
        sub_cell.font = SUBTITLE_FONT
        sub_cell.alignment = Alignment(horizontal="right", vertical="center")
        ws.merge_cells(
            start_row=2, start_column=1,
            end_row=2, end_column=min(ws.max_column or 6, 10)
        )

    # Separator line
    sep_row = 3 if subtitle else 2
    gold_fill = PatternFill(
        start_color=DELMON_COLORS["accent_gold"],
        end_color=DELMON_COLORS["accent_gold"],
        fill_type="solid"
    )
    for col in range(1, min((ws.max_column or 6) + 1, 11)):
        ws.cell(row=sep_row, column=col).fill = gold_fill
    ws.row_dimensions[sep_row].height = 4


def create_dashboard_sheet(wb, data_sheets: list, dashboard_name: str = "لوحة المؤشرات"):
    """Create a dashboard sheet summarizing key metrics from data sheets."""
    if dashboard_name in wb.sheetnames:
        del wb[dashboard_name]

    ds = wb.create_sheet(dashboard_name, 0)
    ds.sheet_view.rightToLeft = True

    # Title
    title_cell = ds.cell(row=1, column=1, value="شركة دلمون للاستثمار")
    title_cell.font = Font(
        name=DELMON_FONT_NAME, size=18, bold=True,
        color=DELMON_COLORS["primary_dark"]
    )
    ds.merge_cells("A1:H1")
    title_cell.alignment = Alignment(horizontal="center", vertical="center")

    sub_cell = ds.cell(row=2, column=1, value="لوحة المؤشرات الرئيسية (Dashboard)")
    sub_cell.font = Font(
        name=DELMON_FONT_NAME, size=14, bold=True,
        color=DELMON_COLORS["accent_gold"]
    )
    ds.merge_cells("A2:H2")
    sub_cell.alignment = Alignment(horizontal="center", vertical="center")

    # Gold separator
    gold_fill = PatternFill(
        start_color=DELMON_COLORS["accent_gold"],
        end_color=DELMON_COLORS["accent_gold"],
        fill_type="solid"
    )
    for col in range(1, 9):
        ds.cell(row=3, column=col).fill = gold_fill
    ds.row_dimensions[3].height = 4

    current_row = 5

    # Add KPI cards for each data sheet
    for sheet_name in data_sheets:
        if sheet_name not in wb.sheetnames:
            continue
        ws = wb[sheet_name]
        if ws.max_row is None or ws.max_row <= 1:
            continue

        # Sheet section header
        section_cell = ds.cell(row=current_row, column=1, value=f"ملخص: {sheet_name}")
        section_cell.font = SUBTITLE_FONT
        ds.merge_cells(
            start_row=current_row, start_column=1,
            end_row=current_row, end_column=8
        )
        section_cell.alignment = Alignment(horizontal="right")
        current_row += 1

        # Find numeric columns and create KPI summary
        kpi_col = 1
        for col in range(1, (ws.max_column or 0) + 1):
            header = ws.cell(row=1, column=col).value
            if header is None:
                continue

            values = []
            for row in range(2, (ws.max_row or 0) + 1):
                val = ws.cell(row=row, column=col).value
                if isinstance(val, (int, float)):
                    values.append(val)

            if not values:
                continue

            # KPI Card
            kpi_header = ds.cell(row=current_row, column=kpi_col, value=str(header))
            kpi_header.font = Font(
                name=DELMON_FONT_NAME, size=9, bold=True,
                color=DELMON_COLORS["text_white"]
            )
            kpi_header.fill = PatternFill(
                start_color=DELMON_COLORS["primary"],
                end_color=DELMON_COLORS["primary"],
                fill_type="solid"
            )
            kpi_header.alignment = Alignment(horizontal="center", vertical="center")
            kpi_header.border = THIN_BORDER

            kpi_value = ds.cell(
                row=current_row + 1, column=kpi_col,
                value=round(sum(values), 2)
            )
            kpi_value.font = Font(
                name=DELMON_FONT_NAME, size=12, bold=True,
                color=DELMON_COLORS["primary_dark"]
            )
            kpi_value.number_format = NUM_FORMAT_NUMBER
            kpi_value.alignment = Alignment(horizontal="center", vertical="center")
            kpi_value.border = THIN_BORDER

            kpi_label = ds.cell(row=current_row + 2, column=kpi_col, value="الإجمالي")
            kpi_label.font = Font(
                name=DELMON_FONT_NAME, size=8, color=DELMON_COLORS["primary"]
            )
            kpi_label.alignment = Alignment(horizontal="center")

            kpi_col += 1
            if kpi_col > 8:
                break

        current_row += 4

    # Set column widths
    for col in range(1, 9):
        ds.column_dimensions[get_column_letter(col)].width = 18

    return ds


def add_chart_to_sheet(ws, chart_type: str, data_col: int, label_col: int,
                       title: str, position: str = "E2",
                       min_row: int = 1, max_row: int = None):
    """Add a chart to a worksheet."""
    if max_row is None:
        max_row = ws.max_row or 1

    if chart_type == "bar":
        chart = BarChart()
        chart.style = 10
    elif chart_type == "pie":
        chart = PieChart()
    elif chart_type == "line":
        chart = LineChart()
        chart.style = 10
    else:
        chart = BarChart()
        chart.style = 10

    chart.title = title
    chart.width = 18
    chart.height = 12

    data = Reference(ws, min_col=data_col, min_row=min_row, max_row=max_row)
    labels = Reference(ws, min_col=label_col, min_row=min_row + 1, max_row=max_row)

    chart.add_data(data, titles_from_data=True)
    chart.set_categories(labels)

    # Apply Delmon colors
    if hasattr(chart, 'series') and chart.series:
        for i, series in enumerate(chart.series):
            colors = [
                DELMON_COLORS["primary_dark"],
                DELMON_COLORS["primary"],
                DELMON_COLORS["accent_gold"],
                DELMON_COLORS["primary_light"],
                DELMON_COLORS["accent_green"],
            ]
            series.graphicalProperties.solidFill = colors[i % len(colors)]

    ws.add_chart(chart, position)


def main():
    parser = argparse.ArgumentParser(description="تطبيق تنسيق دلمون الاحترافي على ملف Excel")
    parser.add_argument("input_file", help="مسار ملف Excel المُدخل")
    parser.add_argument("output_file", help="مسار ملف Excel المُخرج")
    parser.add_argument("--dashboard", action="store_true", help="إنشاء لوحة مؤشرات")
    parser.add_argument("--charts", action="store_true", help="إنشاء رسوم بيانية")
    args = parser.parse_args()

    if not Path(args.input_file).exists():
        print(f"ERROR: الملف غير موجود: {args.input_file}")
        sys.exit(1)

    wb = openpyxl.load_workbook(args.input_file)

    # Apply formatting to all sheets
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        apply_delmon_formatting(ws)
        apply_currency_format(ws)

    # Create dashboard
    if args.dashboard:
        create_dashboard_sheet(wb, wb.sheetnames)

    wb.save(args.output_file)
    print(f"تم حفظ الملف المُنسّق في: {args.output_file}")


if __name__ == "__main__":
    main()
