require('dotenv').config();
const path = require('path');
const { analyseImage, cosineSimilarity } = require('../services/imageAnalysisService');

async function main() {
  const [lostPhoto, foundPhoto, unrelatedPhoto] = process.argv.slice(2);
  if (!lostPhoto || !foundPhoto || !unrelatedPhoto) {
    throw new Error('Usage: npm run test:local-image -- <lost-photo> <found-photo> <unrelated-photo>');
  }

  const lost = await analyseImage(path.resolve(lostPhoto));
  const found = await analyseImage(path.resolve(foundPhoto));
  const unrelated = await analyseImage(path.resolve(unrelatedPhoto));
  const matchingSimilarity = cosineSimilarity(lost.embedding, found.embedding);
  const unrelatedSimilarity = cosineSimilarity(lost.embedding, unrelated.embedding);

  if (matchingSimilarity === null || unrelatedSimilarity === null) {
    throw new Error('The model returned incompatible image embeddings.');
  }
  console.log(`Model: ${lost.embeddingModel}`);
  console.log(`Embedding dimensions: ${lost.embedding.length}`);
  console.log(`Lost/Found cosine similarity: ${matchingSimilarity.toFixed(4)}`);
  console.log(`Lost/unrelated cosine similarity: ${unrelatedSimilarity.toFixed(4)}`);

  if (matchingSimilarity <= unrelatedSimilarity) {
    throw new Error('Expected the similar Lost/Found pair to score higher than the unrelated image.');
  }
  console.log('Local image matching check passed.');
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
