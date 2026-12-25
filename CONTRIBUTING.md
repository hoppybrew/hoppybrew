# Contributing to HoppyBrew

Thank you for wanting to help. **HoppyBrew is open source, but it does not take
code from outside.** It has one maintainer, and people run it at home with their
own data, so the project writes and checks the code itself. Pull requests are open
to the project only. It says nothing about you or your code.

What helps most needs no code at all.

## How you can help

- **Something is wrong:** [open an issue](https://github.com/hoppybrew/hoppybrew/issues/new/choose).
  What you did, what you expected and what happened is worth more than a fix.
- **You know how to fix it:** say so in the issue, in your own words: where it goes
  wrong and what you would do. We write the change, and thank you in it.
- **An idea:** open an issue, or start a
  [discussion](https://github.com/hoppybrew/hoppybrew/discussions).
- **A better translation:** open an issue with the text as it is now and as it should
  be. You can send many at once. See [Translating HoppyBrew](docs/translating.md).
- **A recipe:** press **Share** in the app, or see the
  [recipe collection](https://github.com/hoppybrew/recipes).
- **A security problem** never goes in an issue: see [SECURITY.md](SECURITY.md).

## Your own version

HoppyBrew is free software under the [AGPL-3.0](LICENSE). You may copy it, change it
and run your own version. If others use your version, over a network too, the licence
asks you to offer them its source.

The rest of this page is for working on the code.

## Table of Contents
- [Development Setup](#development-setup)
- [Coding Standards](#coding-standards)
- [Testing](#testing)
- [Changes](#changes)
- [Versioning & Releases](#versioning--releases)
- [AI Agent Collaboration](#ai-agent-collaboration)

## Development Setup

### Prerequisites
- Python 3.11+
- Node.js 20+
- Docker (optional, for containerized development)
- PostgreSQL (for production) or SQLite (for development/testing)

### Backend Setup
```bash
cd services/backend
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### Frontend Setup
```bash
cd services/nuxt3-shadcn
yarn install
```

### Running Tests
```bash
# Backend tests
cd services/backend
pytest -v

# Frontend tests (when available)
cd services/nuxt3-shadcn
yarn test
```

## Coding Standards

### Python (Backend)
- Follow [PEP 8](https://pep8.org/) style guide
- Use type hints for function parameters and return values
- Maximum line length: 88 characters (Black formatter default)
- Use meaningful variable and function names
- Add docstrings to all public functions and classes

### JavaScript/TypeScript (Frontend)
- Use TypeScript for type safety
- Follow the existing code style
- Use meaningful component and variable names
- Add JSDoc comments for complex functions

### General Guidelines
- Write self-documenting code
- Keep functions small and focused (single responsibility)
- Avoid code duplication (DRY principle)
- Use dependency injection instead of module-level singletons
- Handle errors gracefully with appropriate logging

## Testing

### Backend Testing
- All new features must include tests
- Aim for >80% code coverage
- Test files should be in `services/backend/tests/`
- Use pytest fixtures for common test setup
- Mock external dependencies

Example test structure:
```python
def test_feature_name(client, db_session):
    # Arrange
    test_data = {"key": "value"}
    
    # Act
    response = client.post("/endpoint", json=test_data)
    
    # Assert
    assert response.status_code == 200
    assert response.json()["key"] == "value"
```

### Frontend Testing
- Component tests for all UI components
- Integration tests for complex workflows
- E2E tests for critical user journeys

## Changes

1. Start from an issue, and keep a pull request to one feature or fix.
2. Add or change tests, and the documentation with them.
3. Say what the change does, link the issue, and show screenshots of a changed page.
4. All checks have to pass. Changes are squashed when they are merged.

## Versioning & Releases

The version has a **single source of truth**: the repo-root `VERSION` file. It is
propagated to the three consumers that carry a copy of it:

- `services/backend/VERSION` — read by the FastAPI app (`app_version.py`); the
  backend reports it at `GET /version` (and in the OpenAPI schema).
- `services/nuxt3-shadcn/package.json` (`version`) — shown in the UI sidebar.
- `package.json` at the repo root (`version`) — the repo's own manifest.

Never hand-edit those consumers directly. To bump the version:

```bash
./scripts/bump-version.sh [major|minor|patch]   # updates VERSION + all consumers
python scripts/check_versions.py                # verify they agree (CI runs this)
python scripts/check_versions.py --sync         # re-sync consumers from VERSION
```

The **Version Consistency** CI check fails the build if `VERSION` and any of
those consumers drift apart, or if a `VERSION` file or a `package.json` with a
`version` turns up that `scripts/check_versions.py` has not been told about.
After bumping, update `CHANGELOG.md`, commit, tag `vX.Y.Z`, and push the tag.

## AI Agent Collaboration

This project supports multi-agent AI collaboration. If you're an AI agent:

1. Review [`AGENTS.md`](AGENTS.md) for collaboration guidelines
2. Check [`ROADMAP.md`](ROADMAP.md) for project direction
3. Look at the open [GitHub issues](https://github.com/hoppybrew/hoppybrew/issues) for actionable tasks
4. Follow the coding standards above
5. Include detailed commit messages explaining your changes
6. Run all tests before committing
7. Document any assumptions or limitations in your implementation

## Issue Reporting

[Open an issue](https://github.com/hoppybrew/hoppybrew/issues/new/choose) and
pick the form that fits: something is wrong, an idea, or the documentation. The
form asks for what is needed.

Issues are public. A security problem somebody could use goes
[here instead](SECURITY.md).

### How work is tracked
Found something else while working on a change? Make an issue for it instead of
adding it to the same pull request. [How work is tracked](.github/LABELS.md)
says what to write, and explains the labels, the milestones and the order.

## Code of Conduct

This project follows the [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md).
By taking part you agree to it. In short:

- Be respectful and inclusive
- Focus on constructive feedback
- Help others learn and grow
- Give credit where credit is due

## Questions?

- See [SUPPORT.md](SUPPORT.md) for where to ask
- Open an Issue for bugs, feature requests or questions
- Check existing documentation in [`documents/`](documents/)

Thank you for contributing to HoppyBrew! 🍺
