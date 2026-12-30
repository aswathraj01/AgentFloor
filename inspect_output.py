"""Bounded, non-executing checks for a finished Linux scratch job."""
import json
import os
import stat
import sys

MAX_ENTRIES = 1024
MAX_DEPTH = 12
MAX_SOURCE = 256 * 1024
MAX_TOTAL = 2 * 1024 * 1024
MAX_VISIBLE = 16 * 1024 * 1024


def invalid_constant(_):
    raise ValueError


def blank(data):
    # Treat zero-filled placeholders, BOM-only files and Unicode whitespace as blank.
    if not data.strip(b' \t\r\n\v\f\0'):
        return True
    try:
        return not data.decode('utf-8-sig').strip()
    except UnicodeDecodeError:
        return False  # Other binary formats remain unchecked.


def inspect(folder):
    counts = dict(files=0, bytes=0, python=0, json=0, invalid=0, blank=0, unsafe=0)
    entries = total = visible = 0
    directory = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW

    def walk(fd, depth, ignored=False):
        nonlocal entries, total, visible
        if depth > MAX_DEPTH:
            raise ValueError
        with os.scandir(fd) as listing:
            for entry in listing:
                entries += 1
                if entries > MAX_ENTRIES:
                    raise ValueError
                name = entry.name
                skip = ignored or name.startswith('.') or name in ('__pycache__', 'node_modules')
                metadata = entry.stat(follow_symlinks=False)
                if stat.S_ISDIR(metadata.st_mode):
                    child = os.open(name, directory, dir_fd=fd)
                    try:
                        if not os.path.samestat(metadata, os.fstat(child)):
                            raise ValueError
                        walk(child, depth + 1, skip)
                    finally:
                        os.close(child)
                    continue
                # Never open a link or special file, even in ignored subtrees.
                if not stat.S_ISREG(metadata.st_mode) or metadata.st_nlink != 1:
                    counts['unsafe'] += 1
                    continue
                if skip:
                    continue
                visible += metadata.st_size
                if visible > MAX_VISIBLE:
                    raise ValueError
                suffix = name.lower()
                check = suffix.endswith(('.py', '.json'))
                if check:
                    total += metadata.st_size
                    if metadata.st_size > MAX_SOURCE or total > MAX_TOTAL:
                        raise ValueError
                flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK
                with os.fdopen(os.open(name, flags, dir_fd=fd), 'rb') as source:
                    actual = os.fstat(source.fileno())
                    if not os.path.samestat(metadata, actual) or actual.st_nlink != 1:
                        raise ValueError
                    data = source.read(metadata.st_size + 1)
                if len(data) != metadata.st_size:
                    raise ValueError
                if blank(data):
                    counts['blank'] += 1
                    continue
                counts['files'] += 1
                counts['bytes'] += metadata.st_size
                if not check:
                    continue
                try:
                    if suffix.endswith('.py'):
                        compile(data.decode('utf-8-sig'), '<scratch>', 'exec', dont_inherit=True)
                        counts['python'] += 1
                    else:
                        json.loads(data, parse_constant=invalid_constant)
                        counts['json'] += 1
                except (SyntaxError, ValueError, OverflowError, RecursionError):
                    counts['invalid'] += 1

    root = os.open(folder, directory)
    try:
        walk(root, 0)
    finally:
        os.close(root)
    return counts


if __name__ == '__main__':
    import resource
    resource.setrlimit(resource.RLIMIT_CPU, (2, 2))
    resource.setrlimit(resource.RLIMIT_AS, (128 << 20, 128 << 20))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    print(json.dumps(inspect(sys.argv[1])))
