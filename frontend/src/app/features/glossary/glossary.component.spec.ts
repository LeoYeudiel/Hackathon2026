import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { GlossaryComponent } from './glossary.component';

describe('GlossaryComponent', () => {
  let component: GlossaryComponent;
  let fixture: ComponentFixture<GlossaryComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GlossaryComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(GlossaryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should display all glossary entries including the 10 AWS leak causes', () => {
    expect(component.filteredEntries().length).toBe(component.entries.length);
    expect(component.categoryCounts().LEAKS).toBe(10);
  });

  it('should filter by category and search query', () => {
    component.selectCategory('LEAKS');
    expect(component.filteredEntries().every((e) => e.category === 'LEAKS')).toBeTrue();

    component.onSearchInput('bedrock');
    expect(component.filteredEntries().length).toBe(1);
    expect(component.filteredEntries()[0].id).toBe('leak-bedrock');
  });

  it('should toggle card expansion', () => {
    component.collapseAll();
    expect(component.isExpanded('leak-s3')).toBeFalse();
    component.toggleExpand('leak-s3');
    expect(component.isExpanded('leak-s3')).toBeTrue();
  });
});
