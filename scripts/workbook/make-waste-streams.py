"""Regenerate the two-stream Excel study using XlsxWriter. No example readings."""
from datetime import datetime
from pathlib import Path
import xlsxwriter

book = xlsxwriter.Workbook(Path(__file__).resolve().parents[2] / 'src/assets/waste-streams.xlsx', {'in_memory': True})
book.set_properties({'created': datetime(2026, 12, 13)})
runs = book.add_worksheet("Readings")
view = book.add_worksheet("Charts")
ink, blue, green, orange = '#112F47', '#1759A0', '#006D69', '#9E480C'


def band(colour, size=11):
    return book.add_format({'bold': True, 'bg_color': colour, 'font_color': 'white',
                            'valign': 'vcenter', 'text_wrap': True, 'font_size': size})


for tab in (runs, view):
    tab.hide_gridlines(2)
    tab.set_landscape()
    tab.set_paper(9)
    tab.set_zoom(85)
    tab.set_footer('&LLUNA   /   Process study&R&P')
    tab.set_row(0, 30)

head = band(ink, 16)
hint = book.add_format({'font_color': ink, 'bg_color': '#E7F4F2', 'valign': 'vcenter', 'text_wrap': True})
runs.merge_range('A1:H1', 'FIELD_TITLE', head)
runs.merge_range('A2:H2', 'Use equal windows for the same product. Match each net weight to its run after the travel delay. Enter 0 only if checked. Leave unknowns blank.', hint)
runs.set_row(1, 32)
runs.set_row(2, 24)
for c, label in [(0, 'Date / shift'), (2, 'Product'), (4, 'Speed unit'), (6, 'Minutes per run')]:
    runs.write(2, c, label, hint)
runs.set_row(3, 41)
labels = ['Run', 'From - to', 'Waste seen at', 'Set speed', 'Actual speed', 'FIELD_STREAM_A waste (kg)', 'FIELD_STREAM_B waste (kg)', 'Notes', 'FIELD_EXTRA0', 'FIELD_EXTRA1', 'FIELD_EXTRA2']
for c, (label, width) in enumerate(zip(labels, [12, 19, 15, 13, 15, 21, 21, 29, 18, 18, 18])):
    runs.set_column(c, c, width)
    runs.write(3, c, label, band({4: blue, 5: green, 6: orange}.get(c, ink)))
runs.set_column('L:O', 12, None, {'hidden': True})
styles = [book.add_format({'bg_color': colour, 'font_color': ink, 'bottom': 1, 'bottom_color': '#C2D5DF', 'valign': 'vcenter'}) for colour in ['#EFF5F8', '#FFFFFF']]
for r in range(4, 104):
    runs.set_row(r, 23)
    runs.write(r, 0, r - 3, styles[r % 2])
    for c in range(1, len(labels)):
        runs.write_blank(r, c, None, styles[r % 2])
    # Suppress incomplete pairs in XY charts, including a missing X with a recorded Y.
    for c, weight in [(11, 'F'), (13, 'G')]:
        for offset, col in enumerate(['E', weight]):
            runs.write_formula(r, c + offset, f'=IF(COUNT(E{r+1},{weight}{r+1})=2,{col}{r+1},NA())', None, '#N/A')
runs.data_validation('D5:G104', {'validate': 'decimal', 'criteria': '>=', 'value': 0, 'error_message': 'Enter a non-negative number or leave the reading blank.'})
runs.freeze_panes(4, 1)
runs.repeat_rows(0, 3)
runs.fit_to_pages(1, 0)
view.set_column('A:P', 9)
view.merge_range('A1:P1', 'FIELD_TITLE', head)
view.merge_range('A2:P2', 'Top to bottom by run. Right-hand charts compare each waste type with actual speed for matched pairs. A pattern alone does not prove cause.', hint)
view.set_row(1, 28)
view.fit_to_pages(1, 1)
for i, (name, colour) in enumerate([('Actual speed', blue), ('FIELD_STREAM_A waste (kg)', green), ('FIELD_STREAM_B waste (kg)', orange)]):
    for scatter in ([False, True] if i else [False]):
        chart = book.add_chart({'type': 'scatter' if scatter else 'line'})
        x, y = ((9 + i*2, 10 + i*2) if scatter else (0, 4 + i))
        chart.add_series({'name': name, 'categories': ['Readings', 4, x, 103, x], 'values': ['Readings', 4, y, 103, y],
                          'marker': {'type': 'circle', 'size': 6 if scatter else 4, 'fill': {'color': colour}, 'border': {'color': colour}},
                          'line': {'none': True} if scatter else {'color': colour, 'width': 1.5}})
        chart.set_title({'name': name + (' vs actual speed' if scatter else ' by run'), 'name_font': {'size': 12, 'color': ink}})
        chart.set_x_axis({'name': 'Actual running speed' if scatter else 'Run', 'name_font': {'size': 10}})
        chart.set_y_axis({'major_gridlines': {'visible': True, 'line': {'color': '#E4EBF1'}}})
        chart.show_hidden_data()
        chart.set_legend({'none': True})
        chart.set_size({'width': 528, 'height': 355 if scatter else 235})
        view.insert_chart(2 + ((i-1)*18 if scatter else i*12), 8 if scatter else 0, chart)
book.close()
