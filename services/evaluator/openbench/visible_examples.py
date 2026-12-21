"""Read only the explicit quoted arrow chain, excluding explanations."""
import re


def examples(instruction):
    pairs = []
    for line in instruction.splitlines():
        match = re.match(r'^\s*[-*]?\s*(`?"[a-zA-Z ]+"`?(?:\s*->\s*`?"[a-zA-Z ]+"`?)+)', line)
        if match:
            words = re.findall(r'"([a-zA-Z ]+)"', match.group(1))
            pairs.append((words[0], words[-1]))
    # For independent word transformations, also test composition and order.
    if "each word" in instruction.lower() and len(pairs) >= 3 and all(
        a.isalpha() and b.isalpha() for a,b in pairs
    ):
        sample = [pairs[-1],pairs[0],pairs[2],pairs[-1]]
        pairs.append((" ".join(a for a,_ in sample)," ".join(b for _,b in sample)))
    return pairs
