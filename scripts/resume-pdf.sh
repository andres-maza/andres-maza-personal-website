#!/bin/sh
# Print resume/index.html to resume/andres-maza-resume.pdf (one US Letter page, the print
# styles in the page). Run after editing the résumé:  sh scripts/resume-pdf.sh
#
# With the case studies' password in the environment it also prints a private copy, to
# attach when applying, with the password under the website (whose link carries the share key):
#   CASE_STUDY_PASSWORD='…' sh scripts/resume-pdf.sh
# It's made from a temporary copy of the page, deleted straight after, so the password is
# never written into the repo. The copy goes to the Desktop, outside the repo.
set -e
cd "$(dirname "$0")/.."
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
print() {   # print <page> <pdf>
  "$CHROME" --headless=new --disable-gpu --no-pdf-header-footer --run-all-compositor-stages-before-draw \
    --virtual-time-budget=8000 --print-to-pdf="$2" "file://$PWD/$1" 2>/dev/null
  echo "$2: $(mdls -raw -name kMDItemNumberOfPages "$2" 2>/dev/null) page(s)"
}

print resume/index.html "$PWD/resume/andres-maza-resume.pdf"

if [ -n "$CASE_STUDY_PASSWORD" ]; then
  TMP="resume/.private-$$.html"   # beside the page so its ../ links work; ignored by git
  trap 'rm -f "$TMP"' EXIT
  python3 - "$TMP" <<'EOF'
import html, os, sys, urllib.parse
p = os.environ['CASE_STUDY_PASSWORD']
k = urllib.parse.quote(p, safe='')
s = open('resume/index.html').read()
a = '<a href="https://www.andresmaza.com">andresmaza.com</a><!-- password: added only to the private PDF (scripts/resume-pdf.sh) -->'
b = ('<a href="https://www.andresmaza.com/#k=' + k + '">andresmaza.com</a>'
     '<span class="cv-sub"><span class="muted">Password:</span> ' + html.escape(p) + '</span>')
assert s.count(a) == 1, 'password marker not found in resume/index.html'
open(sys.argv[1], 'w').write(s.replace(a, b))
EOF
  print "$TMP" "$HOME/Desktop/Andres-Maza-Resume.pdf"
fi
