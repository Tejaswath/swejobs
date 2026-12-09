"""Official sponsor registers: parse each list and keep only our companies."""
from __future__ import annotations

import unittest

from pipeline import visa_registers as vr

DK_HTML = """<table><tr><td class="xl63"><p class="bodycopy-small">Corti ApS</p></td><td><p>37226017</p></td></tr>
<tr><td><p>Templafy ApS</p></td><td>12345678</td></tr><tr><td><p>Monta Byggeservice A/S</p></td><td>1</td></tr></table>"""

FI_HTML = """<table><thead><tr><th>Name</th></tr></thead><tbody>
<tr> <td>Supercell Oy</td> <td>2336509-6</td> <td>26 May 2023</td> <td>26 May 2028</td> </tr>
<tr> <td>Wärtsilä Finland Oy</td> <td>0357502-9</td> <td>1 June 2023</td> <td>1 June 2028</td> </tr></tbody></table>"""

NL_HTML = """<tbody><tr><th scope="row">Mistral AI B.V.</th><td>1</td></tr>
<tr><th scope="row">&quot;Aa-Dee&quot; Machinefabriek B.V.</th><td>2</td></tr></tbody>"""

UK_CSV = '"Organisation Name","Town/City","County","Type & Rating","Route"\n' \
         '"ElevenLabs Ltd","London","","Worker (A rating)","Skilled Worker"\n' \
         '"Synthesia Limited","London","","Worker (A rating)","Skilled Worker"\n'


class NormalizeTests(unittest.TestCase):
    def test_strips_legal_forms(self) -> None:
        self.assertEqual(vr.normalize_legal_name("Corti ApS"), "corti")
        self.assertEqual(vr.normalize_legal_name("Monta A/S"), "monta")
        self.assertEqual(vr.normalize_legal_name("Supercell Oy"), "supercell")
        self.assertEqual(vr.normalize_legal_name("Synthesia Limited"), "synthesia")
        self.assertEqual(vr.normalize_legal_name("Mistral AI B.V."), "mistral ai")
        self.assertEqual(vr.normalize_legal_name("Wärtsilä Finland Oyj"), "wärtsilä finland")


class ParseTests(unittest.TestCase):
    def test_denmark(self) -> None:
        self.assertEqual(vr.parse_dk(DK_HTML), ["Corti ApS", "Templafy ApS", "Monta Byggeservice A/S"])

    def test_finland(self) -> None:
        self.assertEqual(vr.parse_fi(FI_HTML), ["Supercell Oy", "Wärtsilä Finland Oy"])

    def test_netherlands(self) -> None:
        self.assertEqual(vr.parse_nl(NL_HTML), ["Mistral AI B.V.", '"Aa-Dee" Machinefabriek B.V.'])

    def test_uk(self) -> None:
        self.assertEqual(vr.parse_uk(UK_CSV), ["ElevenLabs Ltd", "Synthesia Limited"])


class MatchTests(unittest.TestCase):
    def test_whole_name_matches_and_country_suffix_is_allowed(self) -> None:
        companies = {"corti": ["corti"], "wartsila": ["wärtsilä"], "monta": ["monta"]}
        found = vr.match_register(["Corti ApS", "Wärtsilä Finland Oy", "Monta Byggeservice A/S"], companies)
        self.assertEqual(found, {"corti": "Corti ApS", "wartsila": "Wärtsilä Finland Oy"})

    def test_short_or_partial_names_do_not_match(self) -> None:
        companies = {"veo": ["veo"], "flower": ["flower"]}
        self.assertEqual(vr.match_register(["Veo Pharma ApS", "Flowerbox Oy"], companies), {})


if __name__ == "__main__":
    unittest.main()
