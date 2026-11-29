import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { PortalSessionService } from '../../services/portal-session.service';
import { UserManagementService } from '../../users/services/user-management.service';
import { GroupEntity } from '../models/group.model';
import { GroupManagementService } from '../services/group-management.service';
import { GroupEditComponent } from './group-edit.component';

describe('GroupEditComponent (#56)', () => {
  let fixture: ComponentFixture<GroupEditComponent>;
  let component: GroupEditComponent;
  let mockGroups: any;
  let mockUsers: any;
  let router: Router;
  let session: PortalSessionService;
  let paramMap$: BehaviorSubject<ParamMap>;

  const group: GroupEntity = {
    id: 'group-1',
    schoolId: 'school-1',
    schoolName: 'Polytechnic Institute',
    name: 'Class 4-ISI-A',
    type: 'class',
    memberCount: 32,
    createdBy: { id: 'u1', fullName: 'Sara Benali', email: 'sara@school.edu' },
    createdAt: '2026-10-20T10:00:00.000Z',
    updatedAt: '2026-10-21T10:00:00.000Z'
  };

  const setup = async (routeId: string | null, prepare?: (session: PortalSessionService) => void) => {
    localStorage.clear();
    paramMap$ = new BehaviorSubject<ParamMap>(convertToParamMap(routeId ? { id: routeId } : {}));
    mockGroups = {
      getGroup: vi.fn().mockReturnValue(of(group)),
      createGroup: vi.fn().mockReturnValue(of({ ...group, id: 'group-new' })),
      updateGroup: vi.fn().mockReturnValue(of(group)),
      extractErrorMessage: vi.fn().mockImplementation((_error, fallback) => fallback ?? 'Error')
    };
    mockUsers = {
      getSchools: vi.fn().mockReturnValue(of([{ id: 'school-1', name: 'Polytechnic Institute', status: 'active' }]))
    };

    await TestBed.configureTestingModule({
      imports: [GroupEditComponent],
      providers: [
        provideRouter([]),
        PortalSessionService,
        { provide: GroupManagementService, useValue: mockGroups },
        { provide: UserManagementService, useValue: mockUsers },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            get snapshot() {
              return { paramMap: paramMap$.value };
            }
          }
        }
      ]
    }).compileComponents();

    session = TestBed.inject(PortalSessionService);
    // The signed-in user must exist before ngOnInit, which reads their school in create mode.
    prepare?.(session);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(GroupEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const asPlatformAdmin = () =>
    session.setUser({
      id: 'pa-1',
      email: 'admin@wamdp.platform',
      fullName: 'Platform Admin',
      status: 'ACTIVE',
      role: 'PLATFORM_ADMIN',
      permissions: ['groups:read', 'groups:create', 'groups:update', 'groups:delete', 'groups:manage_members'],
      schoolIds: [],
      isPlatformAdmin: true,
      assignments: []
    });

  const asSchoolAdmin = () =>
    session.setUser({
      id: 'sa-1',
      email: 'admin@school.edu',
      fullName: 'School Admin',
      status: 'ACTIVE',
      role: 'SCHOOL_ADMIN',
      permissions: ['groups:read', 'groups:create', 'groups:update'],
      schoolIds: ['school-1'],
      schools: [{ id: 'school-1', name: 'Polytechnic Institute' }],
      isPlatformAdmin: false,
      assignments: [
        {
          role: 'SCHOOL_ADMIN',
          scope: 'school',
          schoolId: 'school-1',
          schoolName: 'Polytechnic Institute',
          groupId: null,
          permissions: ['groups:read', 'groups:create', 'groups:update']
        }
      ]
    });

  describe('create mode as a school admin', () => {
    beforeEach(async () => {
      await setup(null, asSchoolAdmin);
    });

    it('starts empty, in create mode, and keeps the school fixed for a school admin', () => {
      expect(component.isEditMode()).toBe(false);
      expect(component.canPickSchool()).toBe(false);
      expect(mockGroups.getGroup).not.toHaveBeenCalled();
      expect(component.form.controls.type.value).toBe('class');
    });

    it('pins a school admin to their own school', () => {
      expect(component.canPickSchool()).toBe(false);
      expect(component.fixedSchoolName()).toBe('Polytechnic Institute');
      expect(component.form.controls.schoolId.value).toBe('school-1');
    });

    it('refuses an empty name with a clear message', () => {
      component.submit();

      expect(mockGroups.createGroup).not.toHaveBeenCalled();
      expect(component.fieldError('name')).toBe('The group name is required.');
    });

    it('creates the group and opens its roster', () => {
      component.form.patchValue({ name: '  Class 5-A  ', type: 'team' });

      component.submit();

      expect(mockGroups.createGroup).toHaveBeenCalledWith({ schoolId: 'school-1', name: 'Class 5-A', type: 'team' });
      expect(router.navigate).toHaveBeenCalledWith(['/admin/groups', 'group-new', 'members']);
    });

    it('shows the backend message when the name is taken in the school (409)', () => {
      component.form.patchValue({ name: 'Taken' });
      mockGroups.createGroup.mockReturnValueOnce(throwError(() => ({ status: 409 })));
      mockGroups.extractErrorMessage.mockReturnValueOnce("A group named 'Taken' already exists in this school");

      component.submit();

      expect(component.submitError()).toBe("A group named 'Taken' already exists in this school");
      expect(component.isSaving()).toBe(false);
    });
  });

  describe('create mode as a platform admin', () => {
    beforeEach(async () => {
      await setup(null, asPlatformAdmin);
    });

    it('lets a platform admin pick the school of the new group', () => {
      expect(component.canPickSchool()).toBe(true);
      expect(component.schools().map((school: { id: string }) => school.id)).toEqual(['school-1']);
    });
  });

  describe('edit mode', () => {
    beforeEach(async () => setup('group-1'));

    it('loads the group and prefills name, type and school', () => {
      expect(component.isEditMode()).toBe(true);
      expect(mockGroups.getGroup).toHaveBeenCalledWith('group-1');
      expect(component.form.getRawValue()).toEqual({ name: 'Class 4-ISI-A', type: 'class', schoolId: 'school-1' });
      expect(component.group()?.createdBy?.fullName).toBe('Sara Benali');
      expect(component.isLoading()).toBe(false);
    });

    it('saves through PATCH and returns to the list', () => {
      component.form.patchValue({ name: 'Renamed Class', type: 'team' });

      component.submit();

      expect(mockGroups.updateGroup).toHaveBeenCalledWith('group-1', { name: 'Renamed Class', type: 'team' });
      expect(router.navigate).toHaveBeenCalledWith(['/admin/groups']);
    });

    it('shows the backend message when the rename collides (409)', () => {
      mockGroups.updateGroup.mockReturnValueOnce(throwError(() => ({ status: 409 })));
      mockGroups.extractErrorMessage.mockReturnValueOnce('A group named X already exists');

      component.submit();

      expect(component.submitError()).toBe('A group named X already exists');
    });
  });

  describe('hardening & multi-school permissions', () => {
    it('rejects whitespace-only name and excludes deactivated schools for platform admin', async () => {
      await setup(null, asPlatformAdmin);
      mockUsers.getSchools.mockReturnValueOnce(
        of([
          { id: 'school-deact', name: 'Closed Campus', status: 'deactivated' },
          { id: 'school-1', name: 'Polytechnic Institute', status: 'active' }
        ])
      );
      paramMap$.next(convertToParamMap({}));
      fixture.detectChanges();

      expect(component.selectableSchools().map((s) => s.id)).toEqual(['school-1']);

      component.form.patchValue({ name: '   ' });
      component.submit();
      expect(mockGroups.createGroup).not.toHaveBeenCalled();
      expect(component.fieldError('name')).toBe('The group name is required.');
    });

    it('lets multi-school creators pick only among schools granting groups:create', async () => {
      await setup(null, (s) =>
        s.setUser({
          id: 'multi-sa',
          email: 'multi@school.edu',
          fullName: 'Multi SA',
          status: 'ACTIVE',
          role: 'SCHOOL_ADMIN',
          permissions: ['groups:read', 'groups:create'],
          schoolIds: ['school-1', 'school-2', 'school-3'],
          schools: [
            { id: 'school-1', name: 'School 1', status: 'active' },
            { id: 'school-2', name: 'School 2', status: 'active' },
            { id: 'school-3', name: 'Read Only 3', status: 'active' },
            { id: 'school-deact', name: 'Deactivated', status: 'deactivated' }
          ],
          isPlatformAdmin: false,
          assignments: [
            {
              role: 'SCHOOL_ADMIN',
              scope: 'school',
              schoolId: 'school-1',
              schoolName: 'School 1',
              groupId: null,
              permissions: ['groups:read', 'groups:create']
            },
            {
              role: 'SCHOOL_ADMIN',
              scope: 'school',
              schoolId: 'school-2',
              schoolName: 'School 2',
              groupId: null,
              permissions: ['groups:read', 'groups:create']
            },
            {
              role: 'CONTENT_MANAGER',
              scope: 'school',
              schoolId: 'school-3',
              schoolName: 'Read Only 3',
              groupId: null,
              permissions: ['groups:read']
            }
          ]
        })
      );

      expect(component.canPickSchool()).toBe(true);
      expect(component.selectableSchools().map((s) => s.id)).toEqual(['school-1', 'school-2']);
      expect(component.form.controls.schoolId.value).toBe('school-1');
    });

    it('hides the form on loadError, blocks unauthorized edit submit, and responds to paramMap switches', async () => {
      await setup('group-1', (s) =>
        s.setUser({
          id: 'multi-sa',
          email: 'multi@school.edu',
          fullName: 'Multi SA',
          status: 'ACTIVE',
          role: 'SCHOOL_ADMIN',
          permissions: ['groups:read', 'groups:update'],
          schoolIds: ['school-1', 'school-2'],
          schools: [
            { id: 'school-1', name: 'School 1', status: 'active' },
            { id: 'school-2', name: 'School 2', status: 'active' }
          ],
          isPlatformAdmin: false,
          assignments: [
            {
              role: 'CONTENT_MANAGER',
              scope: 'school',
              schoolId: 'school-1',
              schoolName: 'School 1',
              groupId: null,
              permissions: ['groups:read']
            },
            {
              role: 'SCHOOL_ADMIN',
              scope: 'school',
              schoolId: 'school-2',
              schoolName: 'School 2',
              groupId: null,
              permissions: ['groups:read', 'groups:update']
            }
          ]
        })
      );

      expect(component.canSave()).toBe(false);
      component.submit();
      expect(mockGroups.updateGroup).not.toHaveBeenCalled();

      mockGroups.getGroup.mockReturnValueOnce(throwError(() => ({ status: 404 })));
      mockGroups.extractErrorMessage.mockReturnValueOnce('Group not found.');
      component.loadGroup('group-404');
      fixture.detectChanges();
      expect(component.loadError()).toBe('Group not found.');
      expect(fixture.nativeElement.querySelector('form')).toBeNull();

      mockGroups.getGroup.mockReturnValueOnce(of({ ...group, id: 'group-2', schoolId: 'school-2', name: 'Class S2' }));
      paramMap$.next(convertToParamMap({ id: 'group-2' }));
      fixture.detectChanges();
      expect(component.groupId()).toBe('group-2');
      expect(component.canSave()).toBe(true);
      expect(component.form.controls.name.value).toBe('Class S2');

      paramMap$.next(convertToParamMap({}));
      fixture.detectChanges();
      expect(component.isEditMode()).toBe(false);
      expect(component.form.controls.name.value).toBe('');
    });
  });
});
