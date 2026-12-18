const stopWords = new Set(['the', 'a', 'an', 'and', 'or', 'with', 'from', 'for', 'to', 'of', 'in', 'on', 'at', 'my']);
const CLIP_SCORE_WEIGHT = 0.85;
const COLOUR_SCORE_WEIGHT = 0.1;
const CHARACTERISTIC_SCORE_WEIGHT = 0.05;

function tokenize(text = '') {
  return [...new Set(String(text).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(word => word && !stopWords.has(word)))];
}
function cosineSimilarity(a, b) {
  const left = new Set(a), right = new Set(b);
  if (!left.size || !right.size) return 0;
  let intersection = 0;
  left.forEach(word => { if (right.has(word)) intersection++; });
  return intersection / Math.sqrt(left.size * right.size);
}
function textSimilarity(a, b) {
  return cosineSimilarity(tokenize(a), tokenize(b));
}

function scoreMatch(lost, found) {
  const title = textSimilarity(lost.title, found.title);
  const description = textSimilarity(lost.description, found.description);
  const category = lost.category?.toLowerCase() === found.category?.toLowerCase() ? 1 : 0;
  const location = textSimilarity(lost.location, found.location);
  const dayDistance = Math.abs(new Date(lost.date) - new Date(found.date)) / 86400000;
  const date = dayDistance <= 30 ? 1 - (dayDistance / 31) : 0;
  const score = Math.round((title * 35 + description * 25 + category * 20 + location * 15 + date * 5) * 100) / 100;
  const reasons = [];
  if (title >= 0.25) reasons.push('Similar item name');
  if (description >= 0.15) reasons.push('Matching description keywords');
  if (category) reasons.push(`Same category: ${lost.category}`);
  if (location >= 0.3) reasons.push('Similar location');
  if (dayDistance <= 30) reasons.push(dayDistance <= 1 ? 'Reported on nearly the same date' : 'Reported within 30 days');
  if (!reasons.length) reasons.push('Potential low-confidence match');
  return { score, reasons };
}

function scoreHybridMatch(lost, found, imageCosineSimilarity) {
  if (!Number.isFinite(imageCosineSimilarity)) throw new Error('A valid image cosine similarity is required');
  const metadataMatch = scoreMatch(lost, found);
  const imageSimilarity = Math.round(Math.max(0, Math.min(1, imageCosineSimilarity)) * 100);
  const score = Math.round((imageSimilarity * 0.65 + metadataMatch.score * 0.35) * 100) / 100;
  const visualReason = imageSimilarity >= 75
    ? 'Strong visual similarity'
    : imageSimilarity >= 50
      ? 'Moderate visual similarity'
      : 'Some visual similarity';
  return {
    score,
    imageSimilarity,
    metadataSimilarity: metadataMatch.score,
    reasons: [visualReason, ...metadataMatch.reasons]
  };
}

function histogramSimilarity(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length || !left.length) return null;
  const validHistogram = histogram =>
    histogram.every(value => Number.isFinite(value) && value >= 0 && value <= 1) &&
    Math.abs(histogram.reduce((sum, value) => sum + value, 0) - 1) < 0.01;
  if (!validHistogram(left) || !validHistogram(right)) return null;
  return Math.max(0, Math.min(1, left.reduce((overlap, value, index) => overlap + Math.min(value, right[index]), 0)));
}

function scoreImageMatch(queryImage, foundImage, clipCosineSimilarity) {
  if (!Number.isFinite(clipCosineSimilarity)) throw new Error('A valid CLIP cosine similarity is required');

  const clip = Math.max(0, Math.min(1, clipCosineSimilarity));
  const colour = histogramSimilarity(queryImage.dominantColourHistogram, foundImage.dominantColourHistogram);
  const queryCharacteristics = queryImage.visualCharacteristics;
  const foundCharacteristics = foundImage.visualCharacteristics;
  let appearance = null;
  if (queryCharacteristics && foundCharacteristics &&
      [queryCharacteristics.aspectRatio, queryCharacteristics.brightness, queryCharacteristics.edgeDensity,
        foundCharacteristics.aspectRatio, foundCharacteristics.brightness, foundCharacteristics.edgeDensity]
        .every(Number.isFinite) &&
      queryCharacteristics.aspectRatio > 0 && foundCharacteristics.aspectRatio > 0) {
    const aspect = Math.exp(-Math.abs(Math.log(queryCharacteristics.aspectRatio / foundCharacteristics.aspectRatio)));
    const brightness = Math.max(0, 1 - Math.abs(queryCharacteristics.brightness - foundCharacteristics.brightness));
    const detail = Math.max(0, 1 - Math.abs(queryCharacteristics.edgeDensity - foundCharacteristics.edgeDensity));
    appearance = aspect * 0.5 + brightness * 0.25 + detail * 0.25;
  }

  const colourWeight = colour === null ? 0 : COLOUR_SCORE_WEIGHT;
  const appearanceWeight = appearance === null ? 0 : CHARACTERISTIC_SCORE_WEIGHT;
  const totalWeight = CLIP_SCORE_WEIGHT + colourWeight + appearanceWeight;
  const visual = (clip * CLIP_SCORE_WEIGHT + (colour ?? 0) * colourWeight + (appearance ?? 0) * appearanceWeight) / totalWeight;
  const matchingCharacteristics = [];
  if (clip >= 0.45) matchingCharacteristics.push('Similar object type and visible appearance (CLIP)');
  if (colour !== null && colour >= 0.55) {
    const colours = [queryImage.mainColour, foundImage.mainColour].filter(Boolean);
    if (colours.length) matchingCharacteristics.push(`Similar dominant photo colours: ${[...new Set(colours)].join(' / ')} (approximate)`);
  }
  if (appearance !== null && appearance >= 0.75) {
    const shape = queryImage.shape && queryImage.shape === foundImage.shape
      ? queryImage.shape.replace(' photo composition', '')
      : 'overall';
    matchingCharacteristics.push(`Similar ${shape} photo composition`);
  }

  return {
    visualSimilarity: Math.round(visual * 100),
    clipSimilarity: Math.round(clip * 100),
    colourSimilarity: colour === null ? null : Math.round(colour * 100),
    characteristicSimilarity: appearance === null ? null : Math.round(appearance * 100),
    matchingCharacteristics
  };
}

exports.scoreMatch = scoreMatch;
exports.scoreHybridMatch = scoreHybridMatch;
exports.scoreImageMatch = scoreImageMatch;
