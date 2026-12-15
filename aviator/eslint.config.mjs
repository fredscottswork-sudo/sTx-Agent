import tseslint from 'typescript-eslint';
export default tseslint.config({ignores:['.next/**','node_modules/**','public/wasm/**']},{files:['src/**/*.ts','src/**/*.tsx'],languageOptions:{parser:tseslint.parser},plugins:{'@typescript-eslint':tseslint.plugin},rules:{'@typescript-eslint/no-explicit-any':'error'}});
