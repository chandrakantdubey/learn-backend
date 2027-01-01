import math
import os
import sys
import time
import unittest

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))

import search_engine as m  # noqa: E402


def near(a, b, eps=1e-9):
    return abs(a - b) <= eps


def ids(results):
    return [r.id for r in results]


def bm25(N, n, tf, dl, avgdl, k1=1.2, b=0.75):
    idf = math.log(1 + (N - n + 0.5) / (n + 0.5))
    return idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * dl) / avgdl)))


def corpus():
    index = m.create_index()
    index.add("d1", "the quick brown fox")
    index.add("d2", "the lazy dog")
    index.add("d3", "quick quick fox jumps")
    return index


class TokenizerTest(unittest.TestCase):
    def test_lower_cases_splits_on_non_alphanumerics_keeps_digits_tracks_character_offsets(self):
        text = "Hello, World-42! It's café time."
        tokens = m.tokenize(text)
        self.assertEqual([t.term for t in tokens], ["hello", "world", "42", "s", "café", "time"])
        for t in tokens:
            self.assertEqual(text[t.start : t.end].lower(), t.term)
        self.assertEqual(text[tokens[0].start : tokens[0].end], "Hello")

    def test_stop_words_are_dropped_but_positions_still_count_them(self):
        tokens = m.tokenize("The state of the art")
        self.assertEqual([(t.term, t.position) for t in tokens], [("state", 1), ("art", 4)])
        self.assertEqual(m.tokenize("and or the"), [])
        self.assertEqual(m.tokenize(""), [])
        self.assertEqual(m.tokenize("...!!!"), [])

    def test_unicode_letters_and_scripts(self):
        self.assertEqual([t.term for t in m.tokenize("ÉCOLE Straße 日本語 привет")], ["école", "straße", "日本語", "привет"])
        self.assertEqual([t.term for t in m.tokenize("naïve 🙂 emoji")], ["naïve", "emoji"])


class IndexingTest(unittest.TestCase):
    def test_add_stats_remove_replace(self):
        index = corpus()
        self.assertEqual(index.stats(), m.Stats(documents=3, terms=6, avg_doc_length=3))
        self.assertIs(index.remove("d2"), True)
        self.assertIs(index.remove("d2"), False)
        self.assertEqual(index.stats(), m.Stats(documents=2, terms=4, avg_doc_length=3.5))
        self.assertEqual(ids(index.search("lazy dog")), [])
        index.add("d1", "completely different words")
        self.assertEqual(ids(index.search("brown")), [])
        self.assertEqual(ids(index.search("different")), ["d1"])
        self.assertEqual(index.stats().documents, 2)

    def test_an_empty_index_returns_nothing(self):
        self.assertEqual(m.create_index().search("anything"), [])
        self.assertEqual(m.create_index().stats(), m.Stats(documents=0, terms=0, avg_doc_length=0))


class RankingTest(unittest.TestCase):
    def test_scores_follow_the_bm25_formula_exactly(self):
        r = corpus().search("quick")
        self.assertEqual(ids(r), ["d3", "d1"])
        self.assertTrue(near(r[0].score, bm25(N=3, n=2, tf=2, dl=4, avgdl=3)), f"d3 {r[0].score}")
        self.assertTrue(near(r[1].score, bm25(N=3, n=2, tf=1, dl=3, avgdl=3)), f"d1 {r[1].score}")

    def test_multi_term_queries_sum_the_per_term_scores_rare_terms_count_for_more(self):
        r = corpus().search("quick fox")
        expected_d1 = bm25(N=3, n=2, tf=1, dl=3, avgdl=3) + bm25(N=3, n=2, tf=1, dl=3, avgdl=3)
        expected_d3 = bm25(N=3, n=2, tf=2, dl=4, avgdl=3) + bm25(N=3, n=2, tf=1, dl=4, avgdl=3)
        by_id = {x.id: x for x in r}
        self.assertTrue(near(by_id["d1"].score, expected_d1))
        self.assertTrue(near(by_id["d3"].score, expected_d3))
        rare = corpus().search("quick jumps")
        self.assertEqual(rare[0].id, "d3")
        self.assertEqual(sorted(ids(corpus().search("lazy fox"))), ["d1", "d2", "d3"])
        self.assertEqual(corpus().search("lazy fox")[0].id, "d2", "lazy is rarer than fox")

    def test_shorter_documents_win_on_equal_term_frequency(self):
        index = m.create_index()
        index.add("short", "search engine")
        index.add("long", "search engine plus lots of other words that are not relevant to the query at all")
        index.add("filler", "unrelated")
        self.assertEqual(ids(index.search("search")), ["short", "long"])

    def test_ties_are_broken_by_document_id(self):
        index = m.create_index()
        for doc_id in ["c", "a", "b"]:
            index.add(doc_id, "same text")
        self.assertEqual(ids(index.search("same")), ["a", "b", "c"])

    def test_limit_is_honored_and_validated(self):
        index = m.create_index()
        for i in range(30):
            index.add(f"d{i:02d}", "common word")
        self.assertEqual(len(index.search("common")), 10)
        self.assertEqual(len(index.search("common", limit=3)), 3)
        self.assertEqual(len(index.search("common", limit=100)), 30)
        for bad in [0, -1, 1.5, "3", float("nan")]:
            with self.assertRaises(ValueError, msg=repr(bad)):
                index.search("common", limit=bad)

    def test_queries_are_analyzed_like_documents(self):
        index = m.create_index()
        index.add("fr", "L'ÉCOLE est fermée")
        index.add("en", "The School is open")
        self.assertEqual(ids(index.search("école")), ["fr"])
        self.assertEqual(ids(index.search("ÉCOLE!!!")), ["fr"])
        self.assertEqual(ids(index.search("SCHOOL")), ["en"])
        self.assertEqual(index.search("the"), [])
        self.assertEqual(index.search(""), [])
        self.assertEqual(index.search("   "), [])
        self.assertEqual(index.search("zzz-unknown"), [])


class QueryLanguageTest(unittest.TestCase):
    def test_required_terms(self):
        index = corpus()
        self.assertEqual(sorted(ids(index.search("+quick +fox"))), ["d1", "d3"])
        self.assertEqual(ids(index.search("+lazy fox")), ["d2"])
        self.assertEqual(ids(index.search("+quick +lazy")), [])
        self.assertEqual(ids(index.search("+nothing quick")), [])

    def test_excluded_terms_and_phrases(self):
        index = corpus()
        self.assertEqual(ids(index.search("quick -brown")), ["d3"])
        self.assertEqual(ids(index.search("quick fox -jumps")), ["d1"])
        self.assertEqual(index.search("-brown"), [])
        self.assertEqual(index.search("-brown -lazy"), [])
        self.assertEqual(sorted(ids(index.search('fox -"lazy dog"'))), ["d1", "d3"])
        self.assertEqual(ids(index.search('fox -"quick brown"')), ["d3"])

    def test_phrases_need_adjacency_and_order(self):
        index = corpus()
        self.assertEqual(ids(index.search('"quick brown"')), ["d1"])
        self.assertEqual(ids(index.search('"brown quick"')), [])
        self.assertEqual(ids(index.search('"quick fox"')), ["d3"])
        self.assertEqual(ids(index.search('"quick quick"')), ["d3"])
        self.assertEqual(ids(index.search('"brown fox jumps"')), [])

    def test_phrases_see_through_stop_words_at_the_right_distance(self):
        index = m.create_index()
        index.add("a", "a masterpiece of the state of the art design")
        index.add("b", "art of the state")
        index.add("c", "state art")
        index.add("d", "state-of-the-art engine")
        self.assertEqual(sorted(ids(index.search('"state of the art"'))), ["a", "d"])
        self.assertEqual(sorted(ids(index.search("state-of-the-art"))), ["a", "d"])
        self.assertEqual(ids(index.search('"state art"')), ["c"])

    def test_phrase_scoring_uses_phrase_frequency(self):
        index = m.create_index()
        index.add("once", "big red car and some other words around it")
        index.add("twice", "big red car and another big red car")
        index.add("none", "red big car")
        r = index.search('"big red"')
        self.assertEqual(ids(r), ["twice", "once"])
        expected = bm25(N=3, n=2, tf=2, dl=7, avgdl=(7 + 7 + 3) / 3)
        self.assertTrue(near(r[0].score, expected), f"{r[0].score} vs {expected}")

    def test_required_and_excluded_phrases(self):
        index = m.create_index()
        index.add("1", "machine learning is fun")
        index.add("2", "learning machine tools")
        index.add("3", "machine learning and deep learning")
        self.assertEqual(sorted(ids(index.search('+"machine learning"'))), ["1", "3"])
        self.assertEqual(ids(index.search('learning -"machine learning"')), ["2"])

    def test_clauses_made_only_of_stop_words_are_ignored(self):
        index = corpus()
        self.assertEqual(ids(index.search("the quick")), ids(index.search("quick")))
        self.assertEqual(ids(index.search("+the quick")), ids(index.search("quick")))
        self.assertEqual(index.search("-the"), [])

    def test_a_repeated_query_term_does_not_double_its_weight(self):
        index = corpus()
        self.assertEqual([r.score for r in index.search("quick quick")], [r.score for r in index.search("quick")])

    def test_an_unclosed_quote_is_an_ordinary_chunk(self):
        index = corpus()
        self.assertEqual(ids(index.search('"quick brown')), ids(index.search("quick brown")))


class SnippetTest(unittest.TestCase):
    def test_snippets_highlight_matching_tokens_and_keep_the_original_spelling(self):
        index = m.create_index()
        index.add("x", "The Quick brown fox over the lazy dog")
        hit = index.search("quick lazy", snippets=True)[0]
        self.assertEqual(hit.snippet, "The <b>Quick</b> brown fox over the <b>lazy</b> dog")

    def test_snippets_window_around_the_first_match_with_ellipses(self):
        index = m.create_index()
        text = "lorem ipsum dolor sit amet " * 6 + "NEEDLE " + "consectetur adipiscing elit " * 6
        index.add("x", text)
        hit = index.search("needle", snippets=True)[0]
        self.assertTrue(hit.snippet.startswith("…"))
        self.assertTrue(hit.snippet.endswith("…"))
        self.assertIn("<b>NEEDLE</b>", hit.snippet)
        plain = hit.snippet.replace("…", "").replace("<b>", "").replace("</b>", "")
        self.assertLessEqual(len(plain), 30 + 6 + 30, f"window of {len(plain)}")
        self.assertIn(plain, text)

    def test_snippets_escape_html_in_the_document_text(self):
        index = m.create_index()
        index.add("x", '<script>alert("x")</script> & search me')
        hit = index.search("search", snippets=True)[0]
        self.assertNotIn("<script>", hit.snippet)
        self.assertEqual(hit.snippet, "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; <b>search</b> me")

    def test_apostrophes_are_escaped(self):
        index = m.create_index()
        index.add("x", "it's a search")
        self.assertEqual(index.search("search", snippets=True)[0].snippet, "it&#39;s a <b>search</b>")

    def test_a_short_document_at_the_start_has_no_leading_ellipsis_and_snippets_are_optional(self):
        index = m.create_index()
        index.add("x", "needle in a haystack")
        self.assertEqual(index.search("needle", snippets=True)[0].snippet, "<b>needle</b> in a haystack")
        self.assertIsNone(index.search("needle")[0].snippet)


class SuggestSerializeScaleTest(unittest.TestCase):
    def test_suggest_completes_prefixes_by_document_frequency_then_alphabetically(self):
        index = m.create_index()
        index.add("1", "search engine searching")
        index.add("2", "search sea seashell")
        index.add("3", "seal search")
        self.assertEqual(index.suggest("sea"), ["search", "sea", "seal", "searching", "seashell"])
        self.assertEqual(index.suggest("sea", 2), ["search", "sea"])
        self.assertEqual(index.suggest("SEAL"), ["seal"])
        self.assertEqual(index.suggest("xyz"), [])

    def test_serialize_and_load_index_round_trip_gives_identical_results(self):
        index = m.create_index(k1=1.5, b=0.5)
        index.add("a", "Persistent indexes are useful")
        index.add("b", "Indexes persist on disk")
        index.add("c", "unrelated")
        data = index.serialize()
        self.assertIsInstance(data, str)
        restored = m.load_index(data)
        for q in ["indexes", '"persistent indexes"', "+disk indexes", "useful -disk"]:
            self.assertEqual(restored.search(q), index.search(q), q)
        self.assertEqual(restored.stats(), index.stats())

    def test_performance_5000_documents_and_200_queries(self):
        words = [f"w{(i * 7919) % 800}x" for i in range(800)]
        seed = 1

        def rand():
            nonlocal seed
            seed = (seed * 1103515245 + 12345) & 0x7FFFFFFF
            return seed / 0x7FFFFFFF

        index = m.create_index()
        start = time.perf_counter()
        for d in range(5000):
            index.add(f"doc{d}", " ".join(words[int(rand() ** 2 * len(words))] for _ in range(40)))
        hits = 0
        for _ in range(200):
            q = (
                f"{words[int(rand() * 800)]} {words[int(rand() * 800)]} "
                f'"{words[int(rand() * 50)]} {words[int(rand() * 50)]}"'
            )
            hits += len(index.search(q))
        elapsed = (time.perf_counter() - start) * 1000
        self.assertGreater(hits, 0)
        self.assertLess(elapsed, 4000, f"took {round(elapsed)} ms")


if __name__ == "__main__":
    unittest.main()
