"""Read only the explicit quoted arrow chain, excluding explanations."""
import re


def examples(instruction):
    pairs = []
    for line in instruction.splitlines():
        match = re.match(r'^\s*[-*]?\s*(`?"[a-zA-Z ]+"`?(?:\s*->\s*`?"[a-zA-Z ]+"`?)+)', line)
        if match:
            words = re.findall(r'"([a-zA-Z ]+)"', match.group(1))
            pairs.append((words[0], words[-1]))
    return pairs
