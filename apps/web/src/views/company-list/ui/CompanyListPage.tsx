import { CompanyList, type CompanyListQuery } from '@/widgets/company-list';

export function CompanyListPage(query: CompanyListQuery) {
  return (
    <main className="flex min-h-screen flex-col items-center bg-white px-5 py-8 md:py-12">
      <div className="flex w-full max-w-page flex-col gap-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 md:text-3xl">기업관</h1>
          <p className="mt-2 text-sm text-gray-500">
            공공데이터로 정리한 기업의 인원, 재무, 구조를 확인해 보세요.
          </p>
        </div>
        <CompanyList {...query} />
      </div>
    </main>
  );
}
