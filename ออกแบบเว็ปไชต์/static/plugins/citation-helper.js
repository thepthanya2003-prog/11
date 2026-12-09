/**
 * UniLib Citation Helper Plugin v1.4.2
 * Helper script for generating APA 7th & IEEE bibliography strings
 * for university library books.
 */
(function (global) {
  function formatAPA(book) {
    const year = book.year || new Date().getFullYear();
    const author = book.author || 'ไม่ระบุผู้แต่ง';
    const title = book.title || 'ไม่ระบุชื่อเรื่อง';
    const publisher = book.publisher || 'สำนักพิมพ์มหาวิทยาลัย';
    return `${author}. (${year}). ${title}. ${publisher}.`;
  }

  function formatIEEE(book) {
    const year = book.year || new Date().getFullYear();
    const author = book.author || 'Unknown Author';
    const title = book.title || 'Untitled';
    const publisher = book.publisher || 'University Press';
    return `${author}, "${title}," ${publisher}, ${year}.`;
  }

  global.UniLibCitation = { formatAPA, formatIEEE };
})(typeof window !== 'undefined' ? window : globalThis);
