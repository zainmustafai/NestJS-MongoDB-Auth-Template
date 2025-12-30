import { Types } from 'mongoose';
import type { Filter, UpdateFilter } from 'mongodb';

// Mongoose 9.x compatible type aliases (uses MongoDB native types)
type FilterQuery<T> = Filter<T>;
type UpdateQuery<T> = UpdateFilter<T>;
type QueryOptions = { sort?: Record<string, 1 | -1>; limit?: number; skip?: number };

/**
 * Base Repository Interface
 * 
 * Defines standard CRUD operations that all repositories must implement.
 * Generic type T represents the document type.
 * 
 * SOLID: Interface Segregation - focused interface for data access
 * SOLID: Dependency Inversion - services depend on this abstraction
 */
export interface IBaseRepository<T> {
  // ============ CREATE ============
  create(data: Partial<T>): Promise<T>;
  createMany(data: Partial<T>[]): Promise<T[]>;

  // ============ READ ============
  findById(id: string | Types.ObjectId): Promise<T | null>;
  findOne(filter: FilterQuery<T>): Promise<T | null>;
  findMany(filter: FilterQuery<T>, options?: QueryOptions): Promise<T[]>;
  findAll(options?: QueryOptions): Promise<T[]>;

  // ============ UPDATE ============
  updateById(id: string | Types.ObjectId, update: UpdateQuery<T>): Promise<T | null>;
  updateOne(filter: FilterQuery<T>, update: UpdateQuery<T>): Promise<T | null>;
  updateMany(filter: FilterQuery<T>, update: UpdateQuery<T>): Promise<number>;

  // ============ DELETE ============
  deleteById(id: string | Types.ObjectId): Promise<boolean>;
  deleteOne(filter: FilterQuery<T>): Promise<boolean>;
  deleteMany(filter: FilterQuery<T>): Promise<number>;

  // ============ UTILITY ============
  exists(filter: FilterQuery<T>): Promise<boolean>;
  count(filter?: FilterQuery<T>): Promise<number>;
}

/**
 * Pagination options
 */
export interface PaginationOptions {
  page?: number;
  limit?: number;
  sort?: Record<string, 1 | -1>;
}

/**
 * Paginated result
 */
export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

/**
 * Extended repository interface with pagination
 */
export interface IPaginatedRepository<T> extends IBaseRepository<T> {
  findPaginated(
    filter: FilterQuery<T>,
    options: PaginationOptions
  ): Promise<PaginatedResult<T>>;
}
