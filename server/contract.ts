import Ajv from "ajv";
import addFormats from "ajv-formats";
import specification from "../generated/openapi.json" with { type: "json" };

const ajv = addFormats(new Ajv({ strict: false }));
ajv.addSchema(specification, "slotly");

export async function readJson(response: Response, method = "get") {
  const path = new URL(response.url).pathname.replaceAll("/", "~1");
  const ref = `slotly#/paths/${path}/${method}/responses/${response.status}/content/application~1json/schema`;
  const validate = ajv.getSchema(ref);
  if (!validate) throw new Error("Missing OpenAPI schema: " + ref);
  const data = await response.json();
  if (!validate(data)) throw new Error(ajv.errorsText(validate.errors));
  return data;
}
