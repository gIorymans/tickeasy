# Build the report with XeLaTeX (fontspec + Times New Roman).
$pdf_mode = 5;
$xelatex = 'xelatex -interaction=nonstopmode -file-line-error -synctex=1 %O %S';
$out_dir = 'build';
@default_files = ('Bao cao_Tot nghiep dot 1_2026.tex');
