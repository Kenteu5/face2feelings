"""
Face2Feeling — Flask Backend (Phase 1)
Provides VADER sentiment analysis via a REST API.

Run:
  pip install -r requirements.txt
  python server.py

The server serves the static frontend files AND provides
the /api/sentiment endpoint for real VADER analysis.
"""

from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer
import os

app = Flask(__name__, static_folder='.', static_url_path='')
CORS(app)

analyzer = SentimentIntensityAnalyzer()


# ── Serve static frontend ──────────────────────────────────
@app.route('/')
def serve_index():
    return send_from_directory('.', 'index.html')


@app.route('/<path:path>')
def serve_static(path):
    if os.path.isfile(path):
        return send_from_directory('.', path)
    return send_from_directory('.', 'index.html')


# ── VADER Sentiment Analysis Endpoint ──────────────────────
# BUG FIX: Route changed from /api/sentiment to /analyze
# to match the frontend fetch URL. The old route caused a 404,
# which the frontend caught silently — so no result appeared.
@app.route('/analyze', methods=['POST'])
def analyze():
    """
    Expects JSON: { "text": "string to analyze" }
    Returns JSON: {
        "sentiment": "Positive" | "Neutral" | "Negative",
        "compound": float,
        "scores": { "pos": float, "neu": float, "neg": float },
        "label": "Positive" | "Neutral" | "Negative"  (alias)
    }
    """
    print('[VADER] /analyze endpoint hit')  # DEBUG

    data = request.get_json(silent=True)
    print(f'[VADER] Received data: {data}')  # DEBUG

    if not data or 'text' not in data:
        print('[VADER] ERROR: Missing "text" field')  # DEBUG
        return jsonify({'error': 'Missing "text" field in request body.'}), 400

    text = data['text'].strip()
    print(f'[VADER] Analyzing text ({len(text)} chars): "{text[:80]}..."')  # DEBUG

    if not text:
        print('[VADER] WARNING: Empty text, returning Neutral')  # DEBUG
        return jsonify({
            'sentiment': 'Neutral',
            'label': 'Neutral',
            'compound': 0.0,
            'pos': 0.0,
            'neu': 1.0,
            'neg': 0.0,
            'scores': { 'pos': 0.0, 'neu': 1.0, 'neg': 0.0 }
        })

    scores = analyzer.polarity_scores(text)
    print(f'[VADER] Raw scores: {scores}')  # DEBUG

    # Standard VADER thresholds
    compound = scores['compound']
    if compound >= 0.05:
        label = 'Positive'
    elif compound <= -0.05:
        label = 'Negative'
    else:
        label = 'Neutral'

    print(f'[VADER] Result: {label} (compound={compound})')  # DEBUG

    result = {
        'sentiment': label,
        'label': label,
        'compound': round(compound, 4),
        'pos': round(scores['pos'], 4),
        'neu': round(scores['neu'], 4),
        'neg': round(scores['neg'], 4),
        'scores': {
            'pos': round(scores['pos'], 4),
            'neu': round(scores['neu'], 4),
            'neg': round(scores['neg'], 4)
        }
    }
    return jsonify(result)


if __name__ == '__main__':
    print('\n  Face2Feeling backend running at http://localhost:5000')
    print('  VADER endpoint: POST /analyze')
    print('  Open http://localhost:5000 in Chrome/Edge\n')
    app.run(debug=True, port=5000)
