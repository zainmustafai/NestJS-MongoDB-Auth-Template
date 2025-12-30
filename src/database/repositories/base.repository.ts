import { Model, Types, Document } from 'mongoose';
import type { Filter, UpdateFilter } from 'mongodb';
import {
  IBaseRepository,
  IPaginatedRepository,
  PaginationOptions,
  PaginatedResult,
} from './interfaces/base-repository.interface';

// Mongoose 9.x compatible type aliases (uses MongoDB native types)
type FilterQuery<T> = Filter<T>;
type UpdateQuery<T> = UpdateFilter<T>;
type QueryOptions = { sort?: Record<string, 1 | -1>; limit?: number; skip?: number };

/**
 * Abstract Base Repository
 * 
 * Provides common CRUD implementations for all repositories.
 * Extend this class and pass your Mongoose model.
 * 
 * SOLID: Open/Closed - extend for specific repos, don't modify
 * SOLID: Single Responsibility - only handles data access
 */
export abstract class BaseRepository<T extends Document>
  implements IPaginatedRepository<T> {
  constructor(protected readonly model: Model<T>) { }

  // ============ CREATE ============

  async create(data: Partial<T>): Promise<T> {
    const document = new this.model(data);
    return document.save();
  }

  async createMany(data: Partial<T>[]): Promise<T[]> {
    return this.model.insertMany(data) as unknown as Promise<T[]>;
  }

  // ============ READ ============

  async findById(id: string | Types.ObjectId): Promise<T | null> {
    const objectId = this.safeToObjectId(id);
    return objectId ? this.model.findById(objectId).exec() : null;
  }

  async findOne(filter: FilterQuery<T>): Promise<T | null> {
    return this.model.findOne(filter).exec();
  }

  async findMany(filter: FilterQuery<T>, options?: QueryOptions): Promise<T[]> {
    let query = this.model.find(filter);

    if (options?.sort) query = query.sort(options.sort);
    if (options?.limit) query = query.limit(options.limit);
    if (options?.skip) query = query.skip(options.skip);

    return query.exec();
  }

  async findAll(options?: QueryOptions): Promise<T[]> {
    return this.findMany({}, options);
  }

  // ============ UPDATE ============

  async updateById(
    id: string | Types.ObjectId,
    update: UpdateQuery<T>
  ): Promise<T | null> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return null;

    return this.model
      .findByIdAndUpdate(objectId, update, { new: true })
      .exec();
  }

  async updateOne(
    filter: FilterQuery<T>,
    update: UpdateQuery<T>
  ): Promise<T | null> {
    return this.model
      .findOneAndUpdate(filter, update, { new: true })
      .exec();
  }

  async updateMany(
    filter: FilterQuery<T>,
    update: UpdateQuery<T>
  ): Promise<number> {
    const result = await this.model.updateMany(filter, update).exec();
    return result.modifiedCount;
  }

  // ============ DELETE ============

  async deleteById(id: string | Types.ObjectId): Promise<boolean> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return false;

    const result = await this.model.findByIdAndDelete(objectId).exec();
    return result !== null;
  }

  async deleteOne(filter: FilterQuery<T>): Promise<boolean> {
    const result = await this.model.deleteOne(filter).exec();
    return result.deletedCount > 0;
  }

  async deleteMany(filter: FilterQuery<T>): Promise<number> {
    const result = await this.model.deleteMany(filter).exec();
    return result.deletedCount;
  }

  // ============ UTILITY ============

  async exists(filter: FilterQuery<T>): Promise<boolean> {
    const count = await this.model.countDocuments(filter).exec();
    return count > 0;
  }

  async count(filter: FilterQuery<T> = {}): Promise<number> {
    return this.model.countDocuments(filter).exec();
  }

  // ============ PAGINATION ============

  async findPaginated(
    filter: FilterQuery<T>,
    options: PaginationOptions = {}
  ): Promise<PaginatedResult<T>> {
    const page = Math.max(1, options.page || 1);
    const limit = Math.min(100, Math.max(1, options.limit || 10));
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      this.model
        .find(filter)
        .sort(options.sort || { createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      this.model.countDocuments(filter).exec(),
    ]);

    const pages = Math.ceil(total / limit);

    return {
      data,
      pagination: {
        total,
        page,
        limit,
        pages,
        hasNext: page < pages,
        hasPrev: page > 1,
      },
    };
  }

  // ============ HELPER METHODS ============

  /**
   * Convert string to ObjectId safely
   * Returns null if conversion fails
   */
  protected safeToObjectId(id: string | Types.ObjectId | undefined | null): Types.ObjectId | null {
    if (!id) return null;

    // If it's already an ObjectId, return it
    if (id instanceof Types.ObjectId) {
      return id;
    }

    // If it's a string, try to convert it
    if (typeof id === 'string') {
      // Remove any whitespace
      const cleanId = id.trim();

      // Check if it's a valid 24-character hex string
      if (/^[0-9a-fA-F]{24}$/.test(cleanId)) {
        try {
          return new Types.ObjectId(cleanId);
        } catch {
          return null;
        }
      }

      // Check if it's a valid 12-byte Uint8Array string representation
      try {
        // Try parsing as base64 or other formats
        return new Types.ObjectId(cleanId);
      } catch {
        return null;
      }
    }

    return null;
  }

  /**
   * Convert string to ObjectId with error throwing
   * Use when you're sure the ID should be valid
   */
  protected toObjectId(id: string | Types.ObjectId): Types.ObjectId {
    const objectId = this.safeToObjectId(id);
    if (!objectId) {
      throw new Error(`Invalid ObjectId: ${id}`);
    }
    return objectId;
  }

  /**
   * Check if a string or ObjectId is valid
   */
  protected isValidObjectId(id: string | Types.ObjectId | undefined | null): boolean {
    return this.safeToObjectId(id) !== null;
  }

  /**
   * Convert ObjectId to string
   */
  protected objectIdToString(id: string | Types.ObjectId): string {
    if (id instanceof Types.ObjectId) {
      return id.toString();
    }
    return id;
  }

  /**
   * Get the underlying Mongoose model
   * Use sparingly - prefer repository methods
   */
  getModel(): Model<T> {
    return this.model;
  }
}