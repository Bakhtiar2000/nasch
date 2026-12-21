import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { IdDto } from 'src/common/id.dto';
import { AuthGuard } from 'src/guard/auth.guard';
import sendResponse from 'src/utils/sendResponse';
import {
  CreateAddressDto,
  UpdateAddressDto,
  UpdateProfileDto,
} from './user.dto';
import { UserService } from './user.service';

/** Everything here is the caller's own: ids come from the token's account, never the request. */
@Controller('users/me')
@UseGuards(AuthGuard)
export class UserController {
  constructor(private readonly users: UserService) {}

  @Get()
  async me(@Req() req: Request, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Profile fetched',
      data: await this.users.me(req.user.id),
    });
  }

  @Patch()
  async update(
    @Body() dto: UpdateProfileDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Profile updated',
      data: await this.users.updateMe(req.user.id, dto),
    });
  }

  @Get('addresses')
  async addresses(@Req() req: Request, @Res() res: Response) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Addresses fetched',
      data: await this.users.addresses(req.user.id),
    });
  }

  @Post('addresses')
  async add(
    @Body() dto: CreateAddressDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.CREATED,
      success: true,
      message: 'Address saved',
      data: await this.users.addAddress(req.user.id, dto),
    });
  }

  @Put('addresses/:id')
  async edit(
    @Param() { id }: IdDto,
    @Body() dto: UpdateAddressDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Address updated',
      data: await this.users.editAddress(req.user.id, id, dto),
    });
  }

  @Delete('addresses/:id')
  async remove(
    @Param() { id }: IdDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    await this.users.removeAddress(req.user.id, id);
    sendResponse(res, {
      statusCode: HttpStatus.OK,
      success: true,
      message: 'Address removed',
      data: null,
    });
  }
}
