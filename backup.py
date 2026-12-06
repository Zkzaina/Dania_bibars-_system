"""Create checked SQLite snapshots and restore them to a new file."""
import argparse
from contextlib import closing
from datetime import datetime
import os
from pathlib import Path
import sqlite3
from tempfile import NamedTemporaryFile
from zoneinfo import ZoneInfo

AMMAN = ZoneInfo('Asia/Amman')


def open_readonly(path):
    return sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True)


def verify(db):
    if db.execute('PRAGMA integrity_check').fetchone() != ('ok',):
        raise RuntimeError('SQLite integrity check failed.')
    if db.execute('PRAGMA foreign_key_check').fetchone():
        raise RuntimeError('SQLite foreign-key check failed.')
    tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    if not {'bookings', 'payments', 'users', 'sessions'} <= tables:
        raise RuntimeError('This is not a supported Dania Baibars database.')


def copy_checked(source, destination, restore=False):
    if not source.is_file():
        raise FileNotFoundError(f'Source database does not exist: {source}')
    if destination.exists():
        raise FileExistsError(f'Destination already exists: {destination}')

    # Build the copy on the destination filesystem, with private permissions.
    # Publish it only after SQLite checks pass. Hard linking refuses an overwrite,
    # including when two scheduled processes race on the same destination.
    with NamedTemporaryFile(dir=destination.parent, prefix='.dania-copy-', delete=False) as temp:
        temporary = Path(temp.name)
    try:
        with closing(open_readonly(source)) as original, closing(sqlite3.connect(temporary)) as copy:
            original.backup(copy)
            verify(copy)
            if restore:
                copy.execute('DELETE FROM sessions')
                copy.commit()
        with temporary.open('rb') as handle:
            os.fsync(handle.fileno())
        os.link(temporary, destination)
    finally:
        temporary.unlink(missing_ok=True)


def daily_backup(source, directory):
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    day = datetime.now(AMMAN).date().isoformat()
    destination = directory / f'dania-bookings-{day}.sqlite3'
    try:
        copy_checked(source, destination)
    except FileExistsError:
        with closing(open_readonly(destination)) as existing:
            verify(existing)
    return destination


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--daily', action='store_true', help='Create one snapshot per Amman date in the destination directory.')
    mode.add_argument('--restore', action='store_true', help='Restore to a new file and revoke existing sessions in the copy.')
    parser.add_argument('source', type=Path)
    parser.add_argument('destination', type=Path)
    args = parser.parse_args()
    if args.daily:
        destination = daily_backup(args.source, args.destination)
    else:
        copy_checked(args.source, args.destination, restore=args.restore)
        destination = args.destination
    print(f'Database checked: {destination}')


if __name__ == '__main__':
    main()
