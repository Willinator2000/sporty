from django.test import SimpleTestCase

from .urls import SPORTS


class SportsAPITests(SimpleTestCase):
    def test_returns_catalog_in_display_order(self):
        response = self.client.get("/api/sports")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["sports"], list(SPORTS))
        self.assertEqual(len({sport["id"] for sport in SPORTS}), len(SPORTS))

    def test_search_supports_aliases_accents_and_category(self):
        query = {"q": "fussball", "category": "Teamsport"}
        sports = self.client.get("/api/sports", query).json()["sports"]
        self.assertEqual([sport["id"] for sport in sports], ["fussball"])
        self.assertEqual(self.client.get("/api/sports", {"q": "JIU JITSU"}).json()["sports"][0]["id"], "bjj")

    def test_empty_and_invalid_inputs(self):
        self.assertEqual(self.client.get("/api/sports", {"category": "Unbekannt"}).json(), {"sports": []})
        self.assertEqual(self.client.get("/api/sports", {"q": "x" * 161}).status_code, 400)
        self.assertEqual(self.client.post("/api/sports").status_code, 405)
