import rawForest from '../../public/artifacts/forest_model.json';
import rawModelCard from '../../public/artifacts/model_card.json';
import {
  ForestArtifactSchema,
  ModelCardArtifactSchema,
  type ForestArtifact,
  type ModelCardArtifact,
} from './forest';

export const BUNDLED_FOREST: ForestArtifact = ForestArtifactSchema.parse(rawForest);
export const BUNDLED_MODEL_CARD: ModelCardArtifact = ModelCardArtifactSchema.parse(rawModelCard);
