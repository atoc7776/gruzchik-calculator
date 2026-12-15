import React from 'react';
import type { AppLanguage } from '../types/calculator';
import { tr } from '../utils/i18n';

interface ErrorBoundaryProps {
  lang: AppLanguage;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Unknown error',
    };
  }

  override render() {
    if (this.state.hasError) {
      const { lang } = this.props;
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F7F9] p-4">
          <div className="max-w-md w-full rounded-2xl border border-red-200 bg-white p-6 shadow-lg space-y-4">
            <h2 className="text-lg font-extrabold text-slate-900">
              {tr(lang, 'Произошла ошибка', 'A apărut o eroare')}
            </h2>
            <p className="text-sm text-slate-600">
              {tr(
                lang,
                'Не удалось выполнить операцию. Попробуйте перезагрузить страницу.',
                'Operațiunea nu a putut fi finalizată. Încercați să reîncărcați pagina.'
              )}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
            >
              {tr(lang, 'Обновить страницу', 'Reîncarcă pagina')}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
