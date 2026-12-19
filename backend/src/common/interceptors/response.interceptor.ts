import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface ApiSuccessEnvelope<T> {
  success: true;
  message: string;
  data: T;
  meta: Record<string, unknown>;
}

@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiSuccessEnvelope<T> | T> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<ApiSuccessEnvelope<T> | T> {
    const res = context.switchToHttp().getResponse();
    // Skip wrapping binary file downloads (PDF, XLSX, CSV)
    const contentType = res.getHeader?.('content-type') || '';
    if (
      typeof contentType === 'string' &&
      (contentType.includes('application/pdf') ||
        contentType.includes('spreadsheetml') ||
        contentType.includes('text/csv') ||
        contentType.includes('application/octet-stream'))
    ) {
      return next.handle();
    }

    return next.handle().pipe(
      map((payload: unknown) => {
        if (
          payload &&
          typeof payload === 'object' &&
          'success' in payload &&
          'data' in payload
        ) {
          return payload as ApiSuccessEnvelope<T>;
        }
        if (
          payload &&
          typeof payload === 'object' &&
          'data' in payload &&
          'meta' in payload
        ) {
          const typed = payload as { data: T; meta: Record<string, unknown>; message?: string };
          return {
            success: true as const,
            message: typed.message || 'Operation completed successfully',
            data: typed.data,
            meta: typed.meta,
          };
        }
        return {
          success: true as const,
          message: 'Operation completed successfully',
          data: payload as T,
          meta: { timestamp: new Date().toISOString() },
        };
      })
    );
  }
}
