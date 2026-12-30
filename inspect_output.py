"""Bounded, non-executing checks for a finished Linux scratch job."""
import json
import os
import stat
import sys

MAX_ENTRIES = 1024
MAX_DEPTH = 12
MAX_SOURCE = 256 * 1024
MAX_TOTAL = 2 * 1024 * 1024


def invalid_constant(_):
    raise ValueError


def inspect(folder):
    counts = dict(files=0, bytes=0, python=0, json=0, invalid=0)
    entries = total = 0
    directory = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW

    def walk(fd, depth):
        nonlocal entries, total
        if depth > MAX_DEPTH:
            raise ValueError
        with os.scandir(fd) as listing:
            for entry in listing:
                entries += 1
                if entries > MAX_ENTRIES:
                    raise ValueError
                name = entry.name
                if name.startswith('.') or name in ('__pycache__', 'node_modules'):
                    continue
                metadata = entry.stat(follow_symlinks=False)
                if stat.S_ISDIR(metadata.st_mode):
                    child = os.open(name, directory, dir_fd=fd)
                    try:
                        walk(child, depth + 1)
                    finally:
                        os.close(child)
                    continue
                if (not stat.S_ISREG(metadata.st_mode) or metadata.st_nlink != 1
                        or metadata.st_size == 0):
                    continue
                counts['files'] += 1
                counts['bytes'] += metadata.st_size
                if not name.endswith(('.py', '.json')):
                    continue
                total += metadata.st_size
                if metadata.st_size > MAX_SOURCE or total > MAX_TOTAL:
                    raise ValueError
                flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK
                with os.fdopen(os.open(name, flags, dir_fd=fd), 'rb') as source:
                    if not os.path.samestat(metadata, os.fstat(source.fileno())):
                        raise ValueError
                    data = source.read(MAX_SOURCE + 1)
                if len(data) != metadata.st_size:
                    raise ValueError
                try:
                    if name.endswith('.py'):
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
