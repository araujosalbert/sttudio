import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'node_modules/**/*',
      'public/**/*',
      'src/**/*',
      '*.js',
      '*.ts',
      '*.json',
      '*.sql'
    ]
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
