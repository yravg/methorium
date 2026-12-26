"""Write review workbooks with a common component table and linked cases."""
from mass_properties import properties


def write_book(path, rows, required, signs, digest):
    import xlsxwriter
    cases = {mode: properties(rows, mode, signs[mode], required)
             for mode in ('lift', 'upend')}
    with xlsxwriter.Workbook(str(path), {'strings_to_formulas': False,
                                        'strings_to_urls': False}) as book:
        head = book.add_format(dict(bg_color='#183A50', font_color='white', bold=True))
        hold = book.add_format(dict(bg_color='#FCE8D7', font_color='#903400', bold=True))
        value = book.add_format(dict(num_format='0.000000', font_color='#115D60'))
        total = book.add_format(dict(bg_color='#CDE9E6', bold=True, num_format='0.000000'))
        def sheet(name, labels):
            s = book.add_worksheet(name)
            s.set_landscape()
            s.fit_to_pages(1, 1)
            s.set_column('A:A', 47)
            s.set_column('B:H', 17)
            s.merge_range('A1:H1', 'HOLD   /   ' + name.upper() + '   /   REVIEW ONLY   /   NO SITE USE', hold)
            s.merge_range('A2:H2', 'Source SHA-256   ' + digest)
            s.write_row(3, 0, labels, head)
            s.freeze_panes(4, 1)
            return s
        inputs = sheet('Inputs', ['Source component', 'Class', 'Mass (t)', 'X (m)', 'Y (m)', 'Z (m)', 'Source row', 'Sheet'])
        inputs.set_column('H:H', 28)
        for j, r in enumerate(rows, 4):
            inputs.write_string(j, 0, r['name'])
            inputs.write_string(j, 1, r['label'])
            inputs.write_row(j, 2, [r['gross'], *r['xyz']], value)
            inputs.write(j, 6, r['row'])
            inputs.write_string(j, 7, r['sheet'])
        for mode, case in cases.items():
            s = sheet(mode, ['Component', 'Included', 'Mass (t)', 'MX (t m)', 'MY (t m)', 'MZ (t m)'])
            s.write('A3', 'Assumed XY multiplier • Z unchanged')
            s.write('B3', signs[mode])
            end = 4 + len(rows)
            for i in range(5, end+1):
                component = rows[i-5]
                active = component['row'] in case['selected']
                mass = component['gross'] if active else 0
                s.write_formula(f'A{i}', f'=Inputs!A{i}', None, component['name'])
                expr = f'Inputs!B{i}="BOTH"'
                if mode == 'lift':
                    expr = f'OR({expr},Inputs!B{i}="LIFT_ONLY")'
                s.write_formula(f'B{i}', f'=IF({expr},1,IF(OR(Inputs!B{i}="SKIP",Inputs!B{i}="LIFT_ONLY"),0,NA()))', None, int(active))
                s.write_formula(f'C{i}', f'=IF(B{i}=1,IF(AND(ISNUMBER(Inputs!C{i}),Inputs!C{i}>0),Inputs!C{i},NA()),0)', value, mass)
                for col in 'DEF':
                    sign = '*$B$3' if col != 'F' else ''
                    index = 'DEF'.index(col)
                    moment = mass * component['xyz'][index] * (signs[mode] if sign else 1) if active else 0
                    s.write_formula(f'{col}{i}', f'=IF(B{i}=1,IF(ISNUMBER(Inputs!{col}{i}),C{i}*Inputs!{col}{i}{sign},NA()),0)', value, moment)
            s.write(f'A{end+1}', 'Totals', total)
            for col, cached in zip('CDEF', [case['raw'][0], *case['moments']]):
                s.write_formula(f'{col}{end+1}', f'=SUM({col}5:{col}{end})', total, float(cached))
            s.write(f'A{end+2}', 'Mass (t)  /  X, Y, Z (m)', total)
            for col, expected in zip('CDEF', case['raw']):
                divisor = '' if col == 'C' else f'/$C${end+1}'
                s.write_formula(f'{col}{end+2}', f'={col}{end+1}{divisor}', total, float(expected))
            s.merge_range(f'A{end+4}:H{end+4}', 'Assumed axes and component selection require review. No dynamics or rigging loads.', hold)

