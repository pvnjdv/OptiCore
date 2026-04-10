import re
import os
import json
from typing import Dict, Any, List, Set
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent


def _normalize_token(t: str) -> str:
    return re.sub(r"[^a-z0-9 ]", "", (t or "").lower()).strip()


# Load a small skill vocabulary from scripts/skill_dataset.csv and extend with common aliases
def _load_skill_vocab() -> Set[str]:
    vocab = set()
    csv_path = BASE_DIR / 'scripts' / 'skill_dataset.csv'
    try:
        with open(csv_path, 'r', encoding='utf-8') as fh:
            next(fh)
            for line in fh:
                parts = line.strip().split(',')
                if len(parts) >= 3:
                    skills = parts[2].strip('"')
                    for s in skills.split(';'):
                        s = s.strip()
                        if s:
                            vocab.add(_normalize_token(s))
    except FileNotFoundError:
        pass

    # common extras
    extras = ['machine learning', 'ml', 'react', 'node', 'nodejs', 'aws', 'docker', 'kubernetes', 'terraform', 'javascript', 'typescript', 'django', 'flask', 'python', 'java']
    for e in extras:
        vocab.add(_normalize_token(e))
    return vocab


SKILL_VOCAB = _load_skill_vocab()


def _llm_parse(query: str) -> Dict[str, Any] | None:
    """Attempt to parse using an LLM (OpenAI). Returns parsed dict or None on failure."""
    key = os.environ.get('OPENAI_API_KEY')
    if not key:
        return None

    try:
        import openai
    except Exception:
        return None

    openai.api_key = key

    prompt = (
        "You are an assistant that extracts structured search filters from a user query about employees.\n"
        "Output a single JSON object with keys: skills (list of strings), experience (object with min integer years or null), role (string or null), projects (list of strings).\n"
        "If a field is not present, return null or empty list.\n\n"
        "Examples:\n"
        "Input: \"Find Python developers with ML experience\"\n"
        "Output: {\"skills\": [\"Python\", \"Machine Learning\"], \"experience\": {\"min\": null}, \"role\": \"developer\", \"projects\": [\"ML\"]}\n\n"
        "Now parse this query:\n"
        + query
        )

    try:
        resp = openai.ChatCompletion.create(
            model=os.environ.get('OPENAI_MODEL', 'gpt-4o-mini'),
            messages=[
                {"role": "system", "content": "You extract structured JSON from short HR search queries."},
                {"role": "user", "content": prompt}
            ],
            max_tokens=300,
            temperature=0.0,
        )
        text = resp['choices'][0]['message']['content'].strip()
        # try to find first JSON substring
        jstart = text.find('{')
        if jstart >= 0:
            jtext = text[jstart:]
        else:
            jtext = text
        parsed = json.loads(jtext)
        # Normalize minimal fields
        if parsed.get('skills') and isinstance(parsed['skills'], list):
            parsed['skills'] = [s for s in parsed['skills'] if s]
        return parsed
    except Exception:
        return None


def parse_nl_query(query: str) -> Dict[str, Any]:
    """Parse a natural language query into structured filters.

    Prefers LLM parsing when `OPENAI_API_KEY` is provided and `openai` is available.
    Falls back to rule-based parsing if not.
    """
    # Try LLM first
    llm_result = _llm_parse(query)
    if llm_result:
        # ensure keys exist
        return {
            'original_query': query,
            'skills': llm_result.get('skills') or [],
            'experience': llm_result.get('experience') or None,
            'role': llm_result.get('role'),
            'projects': llm_result.get('projects') or [],
        }

    # Fallback: rule-based parsing
    q = (query or "").strip()
    q_norm = q.lower()

    # Experience: look for patterns like '3+ years', '3 years', '>=3 years', 'senior', 'junior'
    exp_min = None
    m = re.search(r"(\d+)\s*\+?\s*(?:years|yrs)", q_norm)
    if m:
        try:
            exp_min = int(m.group(1))
        except Exception:
            exp_min = None

    if exp_min is None:
        if 'senior' in q_norm:
            exp_min = 5
        elif 'mid' in q_norm:
            exp_min = 3
        elif 'junior' in q_norm:
            exp_min = 1

    # Role
    role = None
    for r in ['frontend', 'backend', 'full[- ]?stack', 'devops', 'data', 'engineer', 'developer']:
        if re.search(r, q_norm):
            # simplify mapping
            if 'frontend' in q_norm:
                role = 'frontend'
            elif 'backend' in q_norm:
                role = 'backend'
            elif 'full' in q_norm:
                role = 'full-stack'
            elif 'devops' in q_norm:
                role = 'devops'
            elif 'data' in q_norm or 'ml' in q_norm or 'machine learning' in q_norm:
                role = 'data'
            else:
                role = 'developer'
            break

    # Projects/domains: look for common domains
    domains = []
    for dom in ['ml', 'machine learning', 'fintech', 'ecommerce', 'react', 'node']:
        if dom in q_norm:
            domains.append(dom)

    # Skills: token scan against SKILL_VOCAB
    tokens = re.split(r"[\s,]+", re.sub(r"[^a-z0-9, ]", " ", q_norm))
    skills = set()
    for i in range(len(tokens)):
        # try 2-word and 1-word combos
        two = (tokens[i] + ' ' + (tokens[i+1] if i+1 < len(tokens) else '')).strip()
        if _normalize_token(two) in SKILL_VOCAB:
            skills.add(two.strip())
        if _normalize_token(tokens[i]) in SKILL_VOCAB:
            skills.add(tokens[i].strip())

    # Map short forms
    mapped_skills = []
    for s in skills:
        s_norm = _normalize_token(s)
        if s_norm == 'ml':
            mapped_skills.append('Machine Learning')
        elif s_norm == 'node' or s_norm == 'nodejs':
            mapped_skills.append('Node.js')
        else:
            mapped_skills.append(s.title())

    return {
        'original_query': query,
        'skills': mapped_skills,
        'experience': {'min': exp_min} if exp_min is not None else None,
        'role': role,
        'projects': domains,
    }


def build_search_filters(parsed: Dict[str, Any]) -> Dict[str, Any]:
    """Return a dict of simple ORM kwargs based on parsed query.

    Note: more complex filters (joins) are applied in the view.
    """
    filters = {}
    if parsed.get('role'):
        filters['role_keyword'] = parsed['role']
    if parsed.get('experience') and parsed['experience'].get('min') is not None:
        filters['min_experience'] = parsed['experience']['min']
    if parsed.get('skills'):
        filters['skills'] = parsed['skills']
    if parsed.get('projects'):
        filters['projects'] = parsed['projects']
    return filters
