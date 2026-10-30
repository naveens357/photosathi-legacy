#!/usr/bin/env python
"""
Django's command-line entry point for the PhotoSathi backend.

Runs admin tasks such as `migrate`, `test` and `createsuperuser`, using the
settings in `config/settings.py`.
"""

import os
import sys


def main() -> None:
    """Point Django at the project settings and run the given command."""
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    from django.core.management import execute_from_command_line

    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()
