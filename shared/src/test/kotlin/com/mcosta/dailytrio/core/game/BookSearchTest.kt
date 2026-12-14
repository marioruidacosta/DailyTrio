package com.mcosta.dailytrio.core.game

import com.mcosta.dailytrio.core.model.BookChoice
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class BookSearchTest {
    private val pride = BookChoice("Q1", "Pride and Prejudice", "Jane Austen")
    private val eyre = BookChoice("Q2", "Jane Eyre", "Charlotte Brontë")
    private val all = listOf(pride, eyre)

    @Test fun `search ignores case and accents`() {
        assertEquals(listOf(pride), BookSearch.filter(all, "austen"))
        assertEquals(listOf(pride), BookSearch.filter(all, "Austen"))
        assertEquals(listOf(pride), BookSearch.filter(all, "Pride"))
        assertEquals(listOf(eyre), BookSearch.filter(all, "Bronte"))
        assertEquals(listOf(eyre), BookSearch.filter(all, "brontë"))
    }

    @Test fun `every word must prefix a word`() {
        assertEquals(listOf(pride), BookSearch.filter(all, "pri aus"))
        assertTrue(BookSearch.filter(all, "pride eyre").isEmpty())
        assertEquals(all, BookSearch.filter(all, "jane"))
    }

    @Test fun `blank query finds nothing`() {
        assertTrue(BookSearch.filter(all, "").isEmpty())
        assertTrue(BookSearch.filter(all, "   ").isEmpty())
    }

    @Test fun `limit caps the result`() {
        assertEquals(1, BookSearch.filter(all, "jane", limit = 1).size)
    }
}
