import globals from "globals";

const jsxUsesVarsPlugin = {
  rules: {
    "jsx-uses-vars": {
      create(context) {
        const sourceCode = context.sourceCode;
        return {
          JSXOpeningElement(node) {
            if (node.name.type === "JSXIdentifier") {
              if (!/^[a-z]/.test(node.name.name)) {
                sourceCode.markVariableAsUsed(node.name.name, node.name);
              }
            } else if (node.name.type === "JSXMemberExpression") {
              let root = node.name.object;
              while (root.type === "JSXMemberExpression") {
                root = root.object;
              }
              if (root.type === "JSXIdentifier") {
                sourceCode.markVariableAsUsed(root.name, root);
              }
            }
          }
        };
      }
    }
  }
};

export default [
  {
    ignores: ["dist/**", "node_modules/**"]
  },
  {
    files: ["**/*.{js,jsx}"],
    plugins: {
      local: jsxUsesVarsPlugin
    },
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",
      parserOptions: {
        ecmaFeatures: {
          jsx: true
        }
      },
      globals: {
        ...globals.browser,
        ...globals.node
      }
    },
    rules: {
      "local/jsx-uses-vars": "error",
      "no-unused-vars": [
        "error",
        { "argsIgnorePattern": "^_", "caughtErrorsIgnorePattern": "^_" }
      ]
    }
  }
];
