const cookieStr = "better-auth.session_token=test_token_123; Path=/; Expires=Tue, 07 Aug 2026 21:00:00 GMT; HttpOnly; SameSite=Lax";
const parts = cookieStr.split(";").map(p => p.trim());
const [nameValue, ...attrs] = parts;
const eqIdx = nameValue.indexOf("=");
const name = nameValue.slice(0, eqIdx);
const value = nameValue.slice(eqIdx + 1);

const options = {};
for (const attr of attrs) {
  const [attrName, attrVal] = attr.split("=");
  const lower = attrName?.toLowerCase();
  if (lower === "path") options.path = attrVal;
  else if (lower === "domain") options.domain = attrVal;
  else if (lower === "max-age") options.maxAge = Number(attrVal);
  else if (lower === "expires") options.expires = new Date(attrVal);
  else if (lower === "httponly") options.httpOnly = true;
  else if (lower === "secure") options.secure = true;
  else if (lower === "samesite") options.sameSite = attrVal?.toLowerCase();
}
console.log({ name, value, options });
