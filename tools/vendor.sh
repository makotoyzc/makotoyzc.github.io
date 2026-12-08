#!/bin/zsh
# Copy the site's three outside libraries into assets/vendor, so the pages (and the talk)
# work with no internet: KaTeX (math), Observable Plot (charts, bundled with d3 into one
# file), and the two Source fonts. Run once; re-run only to change a version.
set -e
SITE=${0:A:h:h}
V=$SITE/assets/vendor
B=$(mktemp -d)
export PATH=/opt/homebrew/bin:$PATH
cd $B
npm init -y >/dev/null
npm install --no-audit --no-fund katex@0.16.11 @observablehq/plot@0.6.17 \
  @fontsource-variable/source-serif-4@5 @fontsource/source-sans-3@5 esbuild >/dev/null
M=$B/node_modules

rm -rf $V && mkdir -p $V/katex/fonts $V/fonts
# KaTeX: woff2 is enough for every browser that runs the rest of the site
cp $M/katex/dist/katex.min.css $M/katex/dist/katex.min.js $M/katex/dist/contrib/auto-render.min.js $V/katex/
cp $M/katex/dist/fonts/*.woff2 $V/katex/fonts/

# Plot + d3 as one ES module
echo 'export * from "@observablehq/plot";' > entry.js
npx esbuild entry.js --bundle --format=esm --minify --log-level=warning --outfile=$V/plot.js

# Fonts: latin, latin-ext and greek (the page writes Δ, Ω, ψ in running text)
SUBSETS=(latin latin-ext greek)
CSS=$V/fonts/fonts.css
print "/* Source Serif 4 (variable: weight and optical size) and Source Sans 3, from Fontsource. */" > $CSS
face() {  # face <family> <style> <weight> <file> <unicode-range>
  cp $4 $V/fonts/
  print "@font-face { font-family: '$1'; font-style: $2; font-weight: $3; font-display: swap;\n  src: url(./${4:t}) format('woff2'); unicode-range: $5; }" >> $CSS
}
range() { grep -A8 "$1" $2 | grep -m1 unicode-range | sed -E 's/.*unicode-range: *([^;]+);.*/\1/'; }
for s in $SUBSETS; do
  for st in normal italic; do
    css=$M/@fontsource-variable/source-serif-4/opsz${${st:#normal}:+-italic}.css
    f=$M/@fontsource-variable/source-serif-4/files/source-serif-4-$s-opsz-$st.woff2
    face "Source Serif 4" $st "200 900" $f "$(range "source-serif-4-$s-opsz-$st " $css)"
  done
  for w in 400 600; do
    f=$M/@fontsource/source-sans-3/files/source-sans-3-$s-$w-normal.woff2
    face "Source Sans 3" normal $w $f "$(range "source-sans-3-$s-$w-normal " $M/@fontsource/source-sans-3/$w.css)"
  done
done
cp $M/@fontsource-variable/source-serif-4/LICENSE $V/fonts/LICENSE-source-serif-4.txt
cp $M/@fontsource/source-sans-3/LICENSE $V/fonts/LICENSE-source-sans-3.txt
cp $M/katex/LICENSE $V/katex/LICENSE.txt
rm -rf $B
du -sh $V; ls $V $V/fonts
