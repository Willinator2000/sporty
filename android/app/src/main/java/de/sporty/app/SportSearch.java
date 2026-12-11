package de.sporty.app;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

final class SportSearch {
    private static final Pattern MARKS = Pattern.compile("\\p{M}+");
    private static final Pattern SEPARATORS = Pattern.compile("[^a-z0-9]+");

    private SportSearch() {}

    static boolean matches(String searchText, String query) {
        String haystack = normalize(searchText);
        for (String term : normalize(query).split(" ")) {
            if (!haystack.contains(term)) return false;
        }
        return true;
    }

    private static String normalize(String text) {
        String decomposed = Normalizer.normalize(text.toLowerCase(Locale.ROOT), Normalizer.Form.NFD);
        String unaccented = MARKS.matcher(decomposed).replaceAll("").replace("ß", "ss");
        return SEPARATORS.matcher(unaccented).replaceAll(" ").trim();
    }
}
