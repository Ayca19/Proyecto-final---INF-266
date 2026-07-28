import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DocentesService, DocentesController } from './docentes.all';

// =====================================================================
// TESTS DEL SERVICIO
// =====================================================================
describe('DocentesService', () => {
  let service: DocentesService;
  let queryMock: any;
  let schemaMock: any;
  let supabaseServiceMock: any;

  beforeEach(async () => {
    queryMock = {
      insert: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      order: jest.fn(),
      single: jest.fn(),
    };

    schemaMock = {
      from: jest.fn().mockReturnValue(queryMock),
    };

    supabaseServiceMock = {
      getClient: jest.fn().mockReturnValue({
        schema: jest.fn().mockReturnValue(schemaMock),
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocentesService,
        { provide: 'SupabaseService', useValue: supabaseServiceMock },
      ],
    }).compile();

    // Inyectamos manualmente el mock ya que SupabaseService es una clase
    // privada dentro de docentes.all.ts (no exportada por separado)
    service = new DocentesService(supabaseServiceMock);
  });

  it('rechaza una sede inválida', async () => {
    await expect(service.findAll('sede_falsa')).rejects.toThrow(BadRequestException);
  });

  it('crea un docente correctamente', async () => {
    const dto = { nombre: 'Ana', apellido: 'Perez', ci: '123', email: 'a@umsa.bo' };
    queryMock.single.mockResolvedValue({ data: { id_docente: 1, ...dto }, error: null });

    const result = await service.create('sede_umsa', dto as any);

    expect(schemaMock.from).toHaveBeenCalledWith('docentes');
    expect(queryMock.insert).toHaveBeenCalledWith(dto);
    expect(result).toEqual({ id_docente: 1, ...dto });
  });

  it('lanza ConflictException si el CI o email ya existen', async () => {
    queryMock.single.mockResolvedValue({
      data: null,
      error: { code: '23505', message: 'duplicate key' },
    });

    await expect(
      service.create('sede_umsa', {
        nombre: 'Ana',
        apellido: 'Perez',
        ci: '123',
        email: 'a@umsa.bo',
      } as any),
    ).rejects.toThrow(ConflictException);
  });

  it('lista todos los docentes', async () => {
    queryMock.order.mockResolvedValue({
      data: [{ id_docente: 1, nombre: 'Ana' }],
      error: null,
    });

    const result = await service.findAll('sede_umsa');

    expect(result).toEqual([{ id_docente: 1, nombre: 'Ana' }]);
  });

  it('lanza NotFoundException si el docente no existe', async () => {
    queryMock.single.mockResolvedValue({ data: null, error: { message: 'not found' } });

    await expect(service.findOne('sede_umsa', 99)).rejects.toThrow(NotFoundException);
  });

  it('actualiza un docente existente', async () => {
    queryMock.single
      .mockResolvedValueOnce({ data: { id_docente: 1, nombre: 'Ana' }, error: null }) // findOne
      .mockResolvedValueOnce({ data: { id_docente: 1, nombre: 'Ana Maria' }, error: null }); // update

    const result = await service.update('sede_umsa', 1, { nombre: 'Ana Maria' });

    expect(result).toEqual({ id_docente: 1, nombre: 'Ana Maria' });
  });

  it('da de baja (soft delete) a un docente', async () => {
    queryMock.single
      .mockResolvedValueOnce({ data: { id_docente: 1, activo: true }, error: null }) // findOne
      .mockResolvedValueOnce({ data: { id_docente: 1, activo: false }, error: null }); // update

    const result = await service.remove('sede_umsa', 1);

    expect(queryMock.update).toHaveBeenCalledWith({ activo: false });
    expect(result.activo).toBe(false);
  });
});

// =====================================================================
// TESTS DEL CONTROLLER
// =====================================================================
describe('DocentesController', () => {
  let controller: DocentesController;
  let serviceMock: Partial<Record<keyof DocentesService, jest.Mock>>;

  beforeEach(async () => {
    serviceMock = {
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [DocentesController],
      providers: [{ provide: DocentesService, useValue: serviceMock }],
    }).compile();

    controller = module.get<DocentesController>(DocentesController);
  });

  it('llama a create con sede y dto', async () => {
    const dto = { nombre: 'Ana', apellido: 'Perez', ci: '123', email: 'a@umsa.bo' };
    await controller.create('sede_umsa', dto as any);
    expect(serviceMock.create).toHaveBeenCalledWith('sede_umsa', dto);
  });

  it('llama a findAll con el flag de activos', async () => {
    await controller.findAll('sede_umsa', 'true');
    expect(serviceMock.findAll).toHaveBeenCalledWith('sede_umsa', true);
  });

  it('llama a remove (dar de baja)', async () => {
    await controller.remove('sede_umsa', 1);
    expect(serviceMock.remove).toHaveBeenCalledWith('sede_umsa', 1);
  });
});