/** @deprecated Prefer ./converter.js — kept so early imports keep resolving. */
export {
  convertModel,
  convertModelCli,
  createInProcessModelConverterCli,
  createModelConverter,
  listRegisteredExtensions,
  parseFlagsString,
  type ConvertFlags,
  type ConvertRequest,
  type ConvertResult,
  type ModelConverter,
  type ModelConverterRequest,
} from "./converter.js";
