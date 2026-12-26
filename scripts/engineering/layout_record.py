"""Validate a restricted review format for a sequential A3 layout experiment.

This is a benchmark parser only. Its sheet slots cannot change a Procedure.
Each Step occurs once and stage numbers advance only on a bound Step in this
family. Other conventions require a different profile. Counts supplied by a
reviewed case can detect early termination that syntax alone cannot catch.
"""
import re


_PAIR = r'[1-9][0-9]{0,3}/(?:-|[1-9][0-9]{0,3})'
_ROW = re.compile(r'(' + _PAIR + r'(?:,' + _PAIR + r')*) \| ([1-9][0-9]?) \| A3')


def proposal(records, *, steps=None, stages=None):
    """Read ordered labels, including an explicit terminal record."""
    if not isinstance(records, list) or len(records) < 2:
        raise ValueError('Expected at least one sheet and END')
    result = []
    step = stage = 0
    for index, record in enumerate(records, 1):
        if (not isinstance(record, dict) or type(record.get('sheet')) is not int
                or record['sheet'] != index or not isinstance(record.get('label'), str)):
            raise ValueError('Missing or out-of-order sheet record')
        label = record['label']
        if index == len(records):
            if label != 'END':
                raise ValueError('Missing END')
            break
        match = _ROW.fullmatch(label)
        if match is None:
            raise ValueError('Unsupported layout at sheet ' + str(index))
        pairs = []
        for token in match[1].split(','):
            a, b = token.split('/')
            step += 1
            if int(a) != step:
                raise ValueError('Missing, repeated or out-of-order Step')
            if b != '-':
                stage += 1
                if int(b) != stage:
                    raise ValueError('Missing, repeated or out-of-order stage')
            pairs.append((step, None if b == '-' else stage))
        result.append(dict(sheet=index, pairs=pairs, viewport_records=int(match[2]), frame='A3'))
    for value, expected in ((step, steps), (stage, stages)):
        if expected is not None and (type(expected) is not int or value != expected):
            raise ValueError('Layout disagrees with the supplied case count')
    return dict(sheets=result, may_issue=False)
