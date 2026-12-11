import json
import re
import unicodedata
from pathlib import Path

from django.http import JsonResponse
from django.urls import path
from django.views.decorators.http import require_safe

GROUPS = json.loads((Path(__file__).resolve().parents[2] / "shared/sport-groups.json").read_text(encoding="utf-8"))
SPORTS = tuple(
    {"id": sport_id, "category": category, **info}
    for category, group in GROUPS.items()
    for sport_id, info in group.items()
)


def normalize(value):
    decomposed = unicodedata.normalize("NFD", value.casefold())
    stripped = "".join(char for char in decomposed if not unicodedata.combining(char))
    return re.sub(r"[^a-z0-9]+", " ", stripped).strip()


@require_safe
def sports(request):
    query = request.GET.get("q", "")
    category = request.GET.get("category", "")
    if len(query) > 160 or len(category) > 80:
        return JsonResponse({"error": "Suchfilter ist zu lang."}, status=400)

    terms = normalize(query).split()
    matches = [
        sport
        for sport in SPORTS
        if not category or sport["category"] == category
        if all(
            term in normalize(" ".join((sport["label"], sport.get("aliases", ""), sport["category"])))
            for term in terms
        )
    ]
    return JsonResponse({"sports": matches}, json_dumps_params={"ensure_ascii": False})


urlpatterns = [path("api/sports", sports)]
