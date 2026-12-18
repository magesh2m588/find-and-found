const assert = require('node:assert/strict');
const { test } = require('node:test');
const { scoreHybridMatch, scoreImageMatch } = require('../services/matchingService');

const lost = {
  title: 'Black laptop bag',
  description: 'Black laptop bag with a front zipper and shoulder strap',
  category: 'Bags',
  location: 'Central Library',
  date: '2026-12-10'
};
const found = { ...lost };

test('hybrid match score combines visual similarity and every metadata field', () => {
  const similar = scoreHybridMatch(lost, found, 0.9);
  const unrelated = scoreHybridMatch(lost, found, 0.2);
  assert.ok(similar.score > unrelated.score);
  assert.equal(similar.imageSimilarity, 90);
  assert.equal(similar.metadataSimilarity, 100);
  assert.ok(similar.reasons.includes('Strong visual similarity'));
  assert.ok(similar.reasons.includes('Similar item name'));
  assert.ok(similar.reasons.includes('Matching description keywords'));
  assert.ok(similar.reasons.includes('Same category: Bags'));
  assert.ok(similar.reasons.includes('Similar location'));
  assert.ok(similar.reasons.includes('Reported on nearly the same date'));
});

test('image ranking is led by CLIP with supplemental colour and photo characteristics', () => {
  const query = {
    mainColour: 'black',
    shape: 'portrait photo composition',
    dominantColourHistogram: [1, ...Array(11).fill(0)],
    visualCharacteristics: { aspectRatio: 0.6, brightness: 0.2, edgeDensity: 0.2 }
  };
  const sameAppearance = {
    mainColour: 'black',
    shape: 'portrait photo composition',
    dominantColourHistogram: [1, ...Array(11).fill(0)],
    visualCharacteristics: { aspectRatio: 0.6, brightness: 0.2, edgeDensity: 0.2 }
  };
  const differentAppearance = {
    mainColour: 'white',
    shape: 'landscape photo composition',
    dominantColourHistogram: [0, 1, ...Array(10).fill(0)],
    visualCharacteristics: { aspectRatio: 1.8, brightness: 0.8, edgeDensity: 0.7 }
  };
  const matching = scoreImageMatch(query, sameAppearance, 0.8);
  const lessMatching = scoreImageMatch(query, differentAppearance, 0.8);

  assert.ok(matching.visualSimilarity > lessMatching.visualSimilarity);
  assert.equal(matching.clipSimilarity, 80);
  assert.ok(matching.matchingCharacteristics.some(reason => reason.includes('dominant photo colours')));
  assert.ok(matching.matchingCharacteristics.some(reason => reason.includes('portrait photo composition')));
});
