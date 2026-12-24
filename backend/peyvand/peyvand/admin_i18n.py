from django.utils.functional import lazy
from django.utils.translation import get_language


def tr(fa: str, en: str) -> str:
    """Return Persian text when active language is `fa`, otherwise English."""
    lang = (get_language() or "fa").lower()
    return fa if lang.startswith("fa") else en


tr_lazy = lazy(tr, str)
