"""Optional asset maintenance; site build does not require Python or fontTools.

Run with fonttools[woff]==4.66.1. Sources and OFL.txt are kept unchanged.
"""
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
RANGES = [(0x20, 0xFF), (0x2000, 0x206F), (0x20A0, 0x20CF), (0x2190, 0x21FF)]
CODEPOINTS = {cp for start, end in RANGES for cp in range(start, end + 1)}
CODEPOINTS.update([0x131, 0x152, 0x153, 0x2BB, 0x2BC, 0x2C6, 0x2DA, 0x2DC,
                  0x2074, 0x2122, 0x2212, 0x2215, 0xFEFF, 0xFFFD])

for source_name, output_name in [
    ("Inter-VariableFont_opsz,wght.woff2", "Inter-Latin.var.woff2"),
    ("Inter-Italic-VariableFont_opsz,wght.woff2", "Inter-Latin-Italic.var.woff2"),
]:
    source = ROOT / "fonts" / "Inter" / source_name
    output = source.with_name(output_name)
    font = TTFont(source, recalcTimestamp=False)
    expected = CODEPOINTS.intersection(font.getBestCmap())
    axes = [(axis.axisTag, axis.minValue, axis.maxValue) for axis in font["fvar"].axes]
    options = subset.Options()
    options.layout_features += ["tnum", "case"]
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=expected)
    subsetter.subset(font)
    font.flavor = "woff2"
    font.save(output)
    result = TTFont(output)
    assert expected <= set(result.getBestCmap()), "Subset lost a required character"
    assert axes == [(axis.axisTag, axis.minValue, axis.maxValue) for axis in result["fvar"].axes]
    print(f"{output.name}: {source.stat().st_size} -> {output.stat().st_size} bytes; {len(expected)} codepoints")
