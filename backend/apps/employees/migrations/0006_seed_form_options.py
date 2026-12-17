from django.db import migrations


def seed_existing_options(apps, schema_editor):
    Employee = apps.get_model('employees', 'Employee')
    FormOption = apps.get_model('employees', 'FormOption')
    for category, field in [('position', 'position'), ('city', 'address')]:
        seen = set()
        for raw in Employee.objects.exclude(**{f'{field}__isnull': True}).values_list(field, flat=True).distinct():
            name = (raw or '').strip()
            if name and len(name) <= 100 and name.casefold() not in seen:
                seen.add(name.casefold())
                FormOption.objects.get_or_create(category=category, name=name)


class Migration(migrations.Migration):
    dependencies = [('employees', '0005_formoption_and_more')]
    operations = [migrations.RunPython(seed_existing_options, migrations.RunPython.noop)]
