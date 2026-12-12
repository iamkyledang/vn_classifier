# Use the report's Unicode fonts and generate PDF-to-source navigation data.
$pdf_mode = 4;
$lualatex = 'lualatex -synctex=1 -file-line-error %O %S';
