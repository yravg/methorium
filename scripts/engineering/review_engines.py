"""Local review CLI. Inputs must be extracted into a separate working directory."""
import argparse
import hashlib
import json
from pathlib import Path
from native_frame import read_frame, export_review
from calculation_book import write_book


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['frame', 'mass'])
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    raw = args.source.read_bytes()
    if args.output.exists():
        raise FileExistsError(args.output)
    if args.mode == 'frame':
        frame = read_frame(raw.decode('latin1'))
        export_review(frame, args.output)
        print('Members', len(frame['edges']), 'offset cards omitted', frame['omitted_offsets'])
    else:
        data = json.loads(raw)
        write_book(args.output, data['rows'], data['required'], data['signs'],
                   hashlib.sha256(raw).hexdigest())
    print('HOLD / review only')


if __name__ == '__main__':
    run()
