"""Stage 4: Validation of LLM-generated resume parse output.

Responsibility:
  - Validate and repair LLM JSON output
  - Check for hallucinated facts (numeric claims, technologies, etc.)
  - Ensure the parsed data matches expected schema
  - NEVER call the LLM, extract text, or handle builder concerns

Stage-level logging:
  - Logs validation entry with output character count
  - Logs validation outcome (pass/repair/fail)
  - Logs structured error information for repair attempts
"""

import json
import logging
import re
from urllib.parse import urlparse
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger("resumeforge.pipeline.validator")


# ============================================================
# Known platform domains — never put these in a portfolio field
# ============================================================

KNOWN_PLATFORM_DOMAINS: List[str] = [
    "github.com",
    "gitlab.com",
    "bitbucket.org",
    "linkedin.com",
    "leetcode.com",
    "codeforces.com",
    "x.com",
    "twitter.com",
    "hackerrank.com",
]

# ============================================================
# Known deployment / hosting platforms — project demos live here,
# never in the profile portfolio field.
# ============================================================

KNOWN_DEPLOY_DOMAINS: List[str] = [
    "vercel.app",
    "netlify.app",
    "netlify.com",
    "pages.dev",
    "render.com",
    "fly.dev",
    "railway.app",
    "cyclic.app",
    "replit.com",
    "onrender.com",
    "github.io",
    "gitlab.io",
    "herokuapp.com",
    "pythonanywhere.com",
    "streamlit.app",
    "huggingface.co",
]


# ============================================================
# JSON extraction and repair
# ============================================================


def clean_and_parse_json(raw: str) -> Dict[str, Any]:
    """Parse a JSON string from LLM output with multiple fallback strategies.

    Tries (in order):
      1. Direct json.loads
      2. Extract from markdown code block ```json ... ```
      3. Extract from first top-level { ... } block

    Returns:
        Parsed dictionary.

    Raises:
        ValueError: If no valid JSON could be extracted.
    """
    cleaned = raw.strip()

    # Strategy 1: Direct parse
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        pass

    # Strategy 2: Markdown code block
    match_code_block = re.search(
        r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, re.DOTALL | re.IGNORECASE
    )
    if match_code_block:
        try:
            return json.loads(match_code_block.group(1).strip())
        except json.JSONDecodeError:
            pass

    # Strategy 3: First top-level braces block
    match_braces = re.search(r"(\{.*\})", cleaned, re.DOTALL)
    if match_braces:
        try:
            return json.loads(match_braces.group(1).strip())
        except json.JSONDecodeError:
            pass

    raise ValueError("Failed to extract valid JSON block from LLM response.")


# ============================================================
# Hallucination / claim validation
# ============================================================


def extract_numeric_claims(text: str) -> List[str]:
    """Extract numeric claims (percentages, counts, metrics) from text."""
    claims: List[str] = []
    matches = re.findall(r"\b\d+(?:[,.]\d+)*(?:\s*%|\s*percent)?\b", text, re.IGNORECASE)
    for match in matches:
        normalized = match.lower().replace(" percent", "%").replace(" ", "")
        claims.append(normalized)
    return claims


def validate_numeric_claims(
    original_text: str, improved_text: str, context: Optional[str] = None
) -> bool:
    """Verify improved text does not introduce numeric claims absent from source."""
    source = original_text + " " + (context or "")
    source_claims = extract_numeric_claims(source)
    improved_claims = extract_numeric_claims(improved_text)
    for claim in improved_claims:
        if claim not in source_claims:
            return False
    return True


# ============================================================
# Skill alias detection (subset of scoring_service aliases)
# ============================================================

SKILL_ALIASES: Dict[str, Tuple[str, ...]] = {
    "javascript": ("javascript", "js"),
    "typescript": ("typescript", "ts"),
    "react": ("react", "react.js"),
    "nextjs": ("nextjs", "next.js", "next js"),
    "nodejs": ("nodejs", "node.js", "node js"),
    "fastapi": ("fastapi", "fast api"),
    "postgresql": ("postgresql", "postgres"),
    "mongodb": ("mongodb", "mongo"),
    "machine learning": ("machine learning", "ml"),
    "large language models": ("large language models", "llm", "llms"),
    "retrieval augmented generation": ("retrieval augmented generation", "rag"),
    "scikit-learn": ("scikit-learn", "sklearn"),
}


def validate_generated_claims(
    original_text: str, improved_text: str, context: Optional[str] = None
) -> bool:
    """Reject measurable claims and named technologies absent from supplied evidence."""
    source = (original_text + " " + (context or "")).lower()

    # Check numeric claims
    if not validate_numeric_claims(original_text, improved_text, context):
        return False

    # Check skill/technology mentions
    for canonical, aliases in SKILL_ALIASES.items():
        generated_mentions = any(
            re.search(rf"(?<!\w){re.escape(alias)}(?!\w)", improved_text, re.I)
            for alias in aliases
        )
        source_mentions = any(
            re.search(rf"(?<!\w){re.escape(alias)}(?!\w)", source, re.I)
            for alias in aliases
        )
        if generated_mentions and not source_mentions:
            return False

    return True


# ============================================================
# Portfolio URL validation — strict classifier
#
# A URL is a genuine personal website ONLY if:
#   1. Its hostname is NOT a known platform (GitHub, LinkedIn, etc.)
#   2. Its hostname is NOT a known deployment platform (Vercel, Netlify, etc.)
#   3. Its path does NOT look like a repository (github.com/user/repo)
#   4. Its hostname does NOT contain common coding keywords
#
# Examples of valid personal websites:
#   anirudh.dev, john-doe.com, portfolio.example.com
#
# Examples of NOT personal websites:
#   github.com/anirudh/resumeforge (repo)
#   resumeforge.vercel.app (deployment)
#   github.com/anirudh (profile — handled by platform detection)
# ============================================================


def _looks_like_repo_url(url: str, hostname: str) -> bool:
    """Check if a URL looks like a code repository rather than a personal website.

    Heuristics:
      - github.com/user/repo (path has 2+ segments)
      - gitlab.com/user/repo (path has 2+ segments)
      - bitbucket.org/user/repo (path has 2+ segments)
      - Hostname contains 'github.io' with a path
    """
    _CODE_HOSTS = ["github.com", "gitlab.com", "bitbucket.org"]

    if not any(h in hostname for h in _CODE_HOSTS):
        return False

    try:
        parsed = urlparse(url)
        path = parsed.path.strip("/")
    except Exception:
        return False

    segments = path.split("/") if path else []
    return len(segments) >= 2


def is_likely_personal_website(url: str) -> bool:
    """Return True if the URL is a genuine personal website.

    Strictly rejects:
      - Known social/coding platforms (GitHub, LinkedIn, LeetCode, etc.)
      - Known deployment platforms (Vercel, Netlify, Render, Railway, etc.)
      - Repository URLs (github.com/user/repo, gitlab.io/user/repo, etc.)
      - Hostnames containing common coding / project keywords
    """
    lower = url.lower().strip()
    try:
        with_proto = lower if re.match(r"^https?://", lower) else f"https://{lower}"
        hostname = re.sub(r"^www\.", "", urlparse(with_proto).hostname or "")
        parsed = urlparse(with_proto)
    except Exception:  # nosec
        return False

    # Reject known platforms (GitHub, LinkedIn, LeetCode, etc.)
    if hostname in KNOWN_PLATFORM_DOMAINS:
        return False

    # Reject known deployment / hosting platforms
    if any(hostname.endswith(d) for d in KNOWN_DEPLOY_DOMAINS):
        return False

    # Reject URLs that look like code repositories
    if _looks_like_repo_url(with_proto, hostname):
        return False

    # Reject URLs with common coding keywords in the hostname
    _CODING_KEYWORDS = ["github", "gitlab", "bitbucket", "codesandbox", "codepen", "glitch"]
    for kw in _CODING_KEYWORDS:
        if kw in hostname:
            return False

    return True
