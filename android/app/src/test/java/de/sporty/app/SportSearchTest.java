package de.sporty.app;

import org.junit.Test;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public final class SportSearchTest {
    @Test
    public void searchHandlesGermanAndPunctuation() {
        assertTrue(SportSearch.matches("Fußball Teamsport", "FUSSBALL"));
        assertTrue(SportSearch.matches("Brazilian Jiu-Jitsu Kampfsport", "jiu jitsu"));
        assertTrue(SportSearch.matches("Tennis Rückschlag", "ruckschlag tennis"));
        assertFalse(SportSearch.matches("Tennis Rückschlag", "tennis judo"));
    }
}
