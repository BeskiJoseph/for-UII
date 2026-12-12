import { describe, expect, it, vi } from "vitest";
import {
  ConflictException,
  InternalServerErrorException,
  NotFoundException,
} from "@nestjs/common";
import { DesignsController } from "./designs.controller.js";
import { StorageService } from "../common/storage.service.js";
import type { PrismaService } from "../prisma/prisma.service.js";

describe("DesignsController.remove & Storage Cleanup", () => {
  const mockCtx: any = {
    user: { id: "user-123", email: "customer@example.com", role: "CUSTOMER" },
  };

  it("throws NotFoundException if design does not exist or belongs to another user", async () => {
    const mockPrisma: any = {
      design: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
    };
    const mockStorage: any = { delete: vi.fn() };
    const controller = new DesignsController(mockPrisma as PrismaService, mockStorage as StorageService);

    await expect(controller.remove(mockCtx, "nonexistent-id")).rejects.toThrow(NotFoundException);
    expect(mockPrisma.design.findFirst).toHaveBeenCalledWith({
      where: { id: "nonexistent-id", userId: "user-123" },
      include: {
        orderItems: { select: { id: true }, take: 1 },
        cartItems: { select: { id: true }, take: 1 },
      },
    });
  });

  it("throws ConflictException if design is currently in a cart or order", async () => {
    const mockPrisma: any = {
      design: {
        findFirst: vi.fn()
          .mockResolvedValueOnce({
            id: "d-cart",
            userId: "user-123",
            cartItems: [{ id: "cart-item-1" }],
            orderItems: [],
          })
          .mockResolvedValueOnce({
            id: "d-order",
            userId: "user-123",
            cartItems: [],
            orderItems: [{ id: "order-item-1" }],
          }),
      },
    };
    const mockStorage: any = { delete: vi.fn() };
    const controller = new DesignsController(mockPrisma as PrismaService, mockStorage as StorageService);

    // In cart
    await expect(controller.remove(mockCtx, "d-cart")).rejects.toThrow(ConflictException);

    // In order
    await expect(controller.remove(mockCtx, "d-order")).rejects.toThrow(ConflictException);
    expect(mockStorage.delete).not.toHaveBeenCalled();
  });

  it("successfully cleans up S3 panel files and deletes draft design record", async () => {
    const mockPrisma: any = {
      design: {
        findFirst: vi.fn().mockResolvedValue({
          id: "d-clean",
          userId: "user-123",
          cartItems: [],
          orderItems: [],
          panelFiles: {
            front: "panels/d-clean-front.png",
            back: "panels/d-clean-back.png",
          },
        }),
        delete: vi.fn().mockResolvedValue({ id: "d-clean" }),
      },
    };
    const mockStorage: any = {
      delete: vi.fn().mockResolvedValue(undefined),
    };
    const controller = new DesignsController(mockPrisma as PrismaService, mockStorage as StorageService);

    const result = await controller.remove(mockCtx, "d-clean");
    expect(result).toEqual({ ok: true });
    expect(mockStorage.delete).toHaveBeenCalledTimes(2);
    expect(mockStorage.delete).toHaveBeenCalledWith("panels/d-clean-front.png");
    expect(mockStorage.delete).toHaveBeenCalledWith("panels/d-clean-back.png");
    expect(mockPrisma.design.delete).toHaveBeenCalledWith({ where: { id: "d-clean" } });
  });

  it("makes storage cleanup failures observable and safely retryable", async () => {
    const mockPrisma: any = {
      design: {
        findFirst: vi.fn().mockResolvedValue({
          id: "d-retry",
          userId: "user-123",
          cartItems: [],
          orderItems: [],
          panelFiles: {
            front: "panels/d-retry-front.png",
            back: "panels/d-retry-back.png",
          },
        }),
        update: vi.fn().mockResolvedValue({ id: "d-retry" }),
        delete: vi.fn(),
      },
    };

    // Front succeeds, back fails
    const mockStorage: any = {
      delete: vi.fn().mockImplementation(async (key: string) => {
        if (key === "panels/d-retry-back.png") {
          throw new Error("S3 connection timeout");
        }
      }),
    };

    const controller = new DesignsController(mockPrisma as PrismaService, mockStorage as StorageService);

    await expect(controller.remove(mockCtx, "d-retry")).rejects.toThrow(InternalServerErrorException);

    // Successfully deleted front should be removed from remainingFiles, leaving only back
    expect(mockPrisma.design.update).toHaveBeenCalledWith({
      where: { id: "d-retry" },
      data: {
        panelFiles: {
          back: "panels/d-retry-back.png",
        },
      },
    });

    // Database record must NOT be deleted while files remain
    expect(mockPrisma.design.delete).not.toHaveBeenCalled();
  });
});
